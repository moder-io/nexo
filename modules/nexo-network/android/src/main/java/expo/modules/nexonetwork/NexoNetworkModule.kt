package expo.modules.nexonetwork

import android.net.Uri
import android.util.Base64
import android.view.inputmethod.InputMethodManager
import android.webkit.WebView
import android.os.SystemClock
import com.hierynomus.msdtyp.AccessMask
import com.hierynomus.msfscc.FileAttributes
import com.hierynomus.msfscc.fileinformation.FileStandardInformation
import com.hierynomus.mssmb2.SMB2CreateDisposition
import com.hierynomus.mssmb2.SMB2CreateOptions
import com.hierynomus.mssmb2.SMB2ShareAccess
import com.hierynomus.smbj.SMBClient
import com.hierynomus.smbj.SmbConfig
import com.hierynomus.smbj.auth.AuthenticationContext
import com.hierynomus.smbj.share.DiskShare
import com.jcraft.jsch.ChannelShell
import com.jcraft.jsch.HostKey
import com.jcraft.jsch.HostKeyRepository
import com.jcraft.jsch.JSch
import com.jcraft.jsch.UserInfo
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import com.jcraft.jsch.Session
import java.io.OutputStream
import java.io.File
import java.security.MessageDigest
import java.util.concurrent.TimeUnit

private val hostPattern = Regex("""[A-Za-z0-9.-]+|[0-9A-Fa-f:]+""")
private fun Map<String, String>.value(key: String) = this[key].orEmpty()
private fun Map<String, String>.endpoint(): Pair<String, Int> {
  val host = value("host")
  val port = value("port").toIntOrNull()
  require(hostPattern.matches(host) && port != null && port in 1..65535) { "Servidor o puerto no válido." }
  return host to port
}

private fun validSegment(name: String) = name.isNotBlank() && name != "." && name != ".." &&
  name.length <= 255 && name.none { it in "\\/:*?\"<>|" || it.code < 32 }

private fun checkedPath(parts: List<String>): String {
  require(parts.size <= 40 && parts.all(::validSegment)) { "La ruta Samba no es válida." }
  return parts.joinToString("\\")
}

private fun <T> withShare(config: Map<String, String>, action: (DiskShare) -> T): T {
  val (host, port) = config.endpoint()
  val shareName = config.value("share")
  require(validSegment(shareName)) { "Revisa el nombre de la carpeta compartida." }
  val settings = SmbConfig.builder()
    .withSigningRequired(true)
    .withDfsEnabled(false)
    .withTimeout(15, TimeUnit.SECONDS)
    .withSoTimeout(15, TimeUnit.SECONDS)
    .build()
  return SMBClient(settings).use { client ->
    client.connect(host, port).use { connection ->
      val password = config.value("secret").toCharArray()
      try {
        val credentials = AuthenticationContext(config.value("user"), password, config.value("domain").ifEmpty { null })
        val session = connection.authenticate(credentials)
        (session.connectShare(shareName) as? DiskShare
          ?: throw IllegalStateException("El recurso Samba no es una carpeta compartida.")).use(action)
      } finally {
        password.fill('\u0000')
      }
    }
  }
}

private class FingerprintPin(private val expected: String?) : HostKeyRepository {
  var fingerprint: String? = null
    private set

  override fun check(host: String, key: ByteArray): Int {
    val hash = MessageDigest.getInstance("SHA-256").digest(key)
    val actual = "SHA256:" + Base64.encodeToString(hash, Base64.NO_WRAP or Base64.NO_PADDING)
    fingerprint = actual
    return if (expected == actual) HostKeyRepository.OK else HostKeyRepository.CHANGED
  }

  override fun add(hostkey: HostKey?, ui: UserInfo?) = Unit
  override fun remove(host: String?, type: String?) = Unit
  override fun remove(host: String?, type: String?, key: ByteArray?) = Unit
  override fun getKnownHostsRepositoryID() = "Nexo host fingerprint"
  override fun getHostKey(): Array<HostKey> = emptyArray()
  override fun getHostKey(host: String?, type: String?): Array<HostKey> = emptyArray()
}

private fun sshSession(jsch: JSch, config: Map<String, String>, pin: FingerprintPin): Session {
  val (host, port) = config.endpoint()
  jsch.setHostKeyRepository(pin)
  return jsch.getSession(config.value("user"), host, port).apply {
    setConfig("StrictHostKeyChecking", "yes")
    setConfig("server_host_key", "ecdsa-sha2-nistp256,ecdsa-sha2-nistp384,ecdsa-sha2-nistp521")
    setServerAliveInterval(15000)
  }
}

private fun discoverFingerprint(config: Map<String, String>): String {
  val pin = FingerprintPin(null)
  val session = sshSession(JSch(), config, pin)
  try {
    // Strict checking stops this connection at key exchange, before user authentication.
    runCatching { session.connect(12000) }
    return checkNotNull(pin.fingerprint) { "No se pudo obtener la huella ECDSA del servidor." }
  } finally {
    session.disconnect()
  }
}

private fun connectSsh(config: Map<String, String>): Session {
  val expected = config.value("fingerprint")
  require(Regex("SHA256:[A-Za-z0-9+/]{43}").matches(expected)) { "Confirma antes la huella del servidor." }
  val jsch = JSch()
  val pin = FingerprintPin(expected)
  val session = sshSession(jsch, config, pin)
  val secret = config.value("secret")
  val useKey = secret.startsWith("-----BEGIN ")
  try {
    if (useKey) jsch.addIdentity("Nexo", (secret.trimEnd() + "\n").toByteArray(), null, null)
    else session.setPassword(secret)
    session.setConfig("PreferredAuthentications", if (useKey) "publickey" else "password")
    session.connect(12000)
    return session
  } catch (error: Exception) {
    session.disconnect()
    if (pin.fingerprint != null && pin.fingerprint != expected) {
      throw IllegalStateException("La huella SSH del servidor ha cambiado. Verifica el servidor antes de volver a configurarlo.")
    }
    throw IllegalStateException("No se pudo conectar por SSH. Revisa la red, el usuario y la credencial.")
  } finally {
    jsch.removeAllIdentity()
  }
}

private class SshShell(private val session: Session, private val channel: ChannelShell) {
  private val buffer = StringBuilder()
  private val lock = java.lang.Object()
  @Volatile private var closing = false
  private val input = channel.inputStream
  private val output: OutputStream = channel.outputStream
  @Volatile private var finished = false

  fun open(cols: Int, rows: Int) {
    channel.setPtyType("xterm-256color", cols, rows, 0, 0)
    channel.connect(12000)
    Thread({
      try {
        input.reader(Charsets.UTF_8).use { reader ->
          val chunk = CharArray(4096)
          while (true) {
            val count = reader.read(chunk)
            if (count < 0) break
            val keepReading = synchronized(lock) {
              while (!closing && buffer.length >= 65536) lock.wait()
              if (!closing) buffer.append(chunk, 0, count)
              !closing
            }
            if (!keepReading) break
          }
        }
      } catch (_: java.io.IOException) {
        // Closing the channel interrupts the reader.
      } finally {
        close()
        finished = true
      }
    }, "Nexo SSH reader").start()
  }

  fun read(): Map<String, Any> {
    val closed = finished
    val data = synchronized(lock) {
      buffer.toString().also {
        buffer.setLength(0)
        lock.notifyAll()
      }
    }
    return mapOf("data" to data, "closed" to closed)
  }

  fun write(data: String) {
    check(!finished && channel.isConnected) { "La sesión SSH está cerrada." }
    output.write(data.toByteArray(Charsets.UTF_8))
    output.flush()
  }

  fun resize(cols: Int, rows: Int) {
    if (channel.isConnected) channel.setPtySize(cols, rows, 0, 0)
  }

  fun close() {
    synchronized(lock) {
      if (closing) return
      closing = true
      lock.notifyAll()
    }
    channel.disconnect()
    session.disconnect()
  }
}

class NexoNetworkModule : Module() {
  private val shells = java.util.concurrent.ConcurrentHashMap<String, SshShell>()
  private fun cacheDir(): File = appContext.reactContext?.cacheDir
    ?: throw IllegalStateException("El almacenamiento de la app no está disponible.")

  private fun transferProgress(id: String, total: Long): (Long) -> Unit {
    var lastUpdate = 0L
    return { bytes ->
      val now = SystemClock.elapsedRealtime()
      if (now - lastUpdate >= 180 || bytes == total) {
        lastUpdate = now
        sendEvent("onSmbProgress", mapOf("id" to id, "bytes" to bytes.toDouble(), "total" to total.toDouble()))
      }
    }
  }

  override fun definition() = ModuleDefinition {
    Name("NexoNetwork")
    Events("onSmbProgress")

    OnCreate {
      appContext.reactContext?.cacheDir?.let(::pruneSmbDownloads)
    }

    OnDestroy {
      shells.values.forEach { it.close() }
      shells.clear()
    }

    AsyncFunction("sshFingerprint") { profile: Map<String, String> ->
      discoverFingerprint(profile)
    }

    AsyncFunction("sshVerify") { profile: Map<String, String> ->
      connectSsh(profile).disconnect()
    }

    AsyncFunction("sshOpen") { profile: Map<String, String>, cols: Int, rows: Int ->
      require(cols in 2..500 && rows in 1..300)
      val session = connectSsh(profile)
      try {
        val shell = SshShell(session, session.openChannel("shell") as ChannelShell)
        shell.open(cols, rows)
        java.util.UUID.randomUUID().toString().also { shells[it] = shell }
      } catch (error: Exception) {
        session.disconnect()
        throw IllegalStateException("El servidor no pudo abrir una terminal SSH.")
      }
    }

    AsyncFunction("sshRead") { id: String ->
      val shell = shells[id]
      val result = shell?.read() ?: mapOf("data" to "", "closed" to true)
      if (result["closed"] == true) shells.remove(id)
      result
    }

    AsyncFunction("sshWrite") { id: String, data: String ->
      val shell = checkNotNull(shells[id]) { "La sesión SSH está cerrada." }
      shell.write(data)
    }

    AsyncFunction("sshShowKeyboard") {
      val webView = appContext.currentActivity?.currentFocus as? WebView
      webView?.context?.getSystemService(InputMethodManager::class.java)
        ?.showSoftInput(webView, InputMethodManager.SHOW_IMPLICIT)
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("sshResize") { id: String, cols: Int, rows: Int ->
      require(cols in 2..500 && rows in 1..300)
      shells[id]?.resize(cols, rows)
    }

    AsyncFunction("sshClose") { id: String ->
      shells.remove(id)?.close()
    }

    AsyncFunction("smbList") { profile: Map<String, String>, path: List<String> ->
      withShare(profile) { share ->
        share.list(checkedPath(path)).filter { validSegment(it.fileName) }.map { entry ->
          mapOf(
            "name" to entry.fileName,
            "directory" to ((entry.fileAttributes and FileAttributes.FILE_ATTRIBUTE_DIRECTORY.getValue()) != 0L),
            "size" to entry.endOfFile,
          )
        }
      }
    }

    AsyncFunction("smbMkdir") { profile: Map<String, String>, path: List<String> ->
      require(path.isNotEmpty()) { "Escribe un nombre de carpeta." }
      withShare(profile) { it.mkdir(checkedPath(path)) }
    }

    AsyncFunction("smbDownload") { profile: Map<String, String>, path: List<String>, transferId: String ->
      val remotePath = checkedPath(path)
      require(path.isNotEmpty()) { "Selecciona un archivo." }
      val cache = cacheDir()
      pruneSmbDownloads(cache)
      val target = cacheSmbDownload(cache, path.last()) { target ->
        withShare(profile) { share ->
          share.openFile(remotePath, setOf(AccessMask.GENERIC_READ), null, SMB2ShareAccess.ALL,
            SMB2CreateDisposition.FILE_OPEN, setOf(SMB2CreateOptions.FILE_NON_DIRECTORY_FILE)).use { file ->
            val size = file.getFileInformation(FileStandardInformation::class.java).endOfFile
            val buffer = ByteArray(64 * 1024)
            target.outputStream().buffered().use { output ->
              val progress = transferProgress(transferId, size)
              var offset = 0L
              while (offset < size) {
                val length = minOf(buffer.size.toLong(), size - offset).toInt()
                val count = file.read(buffer, offset, 0, length)
                check(count > 0) { "El archivo cambió durante la descarga." }
                output.write(buffer, 0, count)
                offset += count
                progress(offset)
              }
            }
          }
        }
      }
      Uri.fromFile(target).toString()
    }

    AsyncFunction("smbUpload") { profile: Map<String, String>, path: List<String>, uri: String, transferId: String ->
      require(path.isNotEmpty()) { "Selecciona un archivo." }
      val remotePath = checkedPath(path)
      val sourceUri = Uri.parse(uri)
      require(sourceUri.scheme == "content") { "Selecciona el archivo desde el selector de Android." }
      val resolver = appContext.reactContext?.contentResolver
        ?: throw IllegalStateException("El almacenamiento de la app no está disponible.")
      withShare(profile) { share ->
        // A failed copy leaves no partial file under the requested name.
        val temporary = checkedPath(path.dropLast(1) + ".nexo-${java.util.UUID.randomUUID()}.upload")
        var created = false
        try {
          share.openFile(temporary, setOf(AccessMask.GENERIC_WRITE, AccessMask.DELETE), null, SMB2ShareAccess.ALL,
            SMB2CreateDisposition.FILE_CREATE, setOf(SMB2CreateOptions.FILE_NON_DIRECTORY_FILE)).use { file ->
            created = true
            val input = checkNotNull(resolver.openInputStream(sourceUri)) { "El archivo seleccionado no está disponible." }
            val size = runCatching { resolver.openAssetFileDescriptor(sourceUri, "r")?.use { it.length } }.getOrNull() ?: -1L
            val progress = transferProgress(transferId, size)
            input.use { source ->
              file.outputStream.use { output ->
                val buffer = ByteArray(64 * 1024)
                var copied = 0L
                while (true) {
                  val count = source.read(buffer)
                  if (count < 0) break
                  output.write(buffer, 0, count)
                  copied += count
                  progress(copied)
                }
              }
            }
            file.rename(remotePath, false)
          }
          created = false
        } finally {
          if (created) runCatching { share.rm(temporary) }
        }
      }
    }
  }
}
