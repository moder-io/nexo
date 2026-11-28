package expo.modules.nexonetwork

import android.net.Uri
import android.util.Base64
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
import com.jcraft.jsch.ChannelExec
import com.jcraft.jsch.HostKey
import com.jcraft.jsch.HostKeyRepository
import com.jcraft.jsch.JSch
import com.jcraft.jsch.UserInfo
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.ByteArrayOutputStream
import java.io.File
import java.security.MessageDigest
import java.util.concurrent.TimeUnit

private val hostPattern = Regex("""[A-Za-z0-9.-]+|[0-9A-Fa-f:]+""")
private val sshTasks = mapOf(
  "system" to "uname -a; uptime",
  "disk" to "df -h",
  "memory" to "free -h",
  "update" to "LC_ALL=C sudo -n /usr/bin/apt-get update"
)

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

private class FingerprintPin(private val expected: String) : HostKeyRepository {
  override fun check(host: String, key: ByteArray): Int {
    val hash = MessageDigest.getInstance("SHA-256").digest(key)
    val fingerprint = "SHA256:" + Base64.encodeToString(hash, Base64.NO_WRAP or Base64.NO_PADDING)
    return if (MessageDigest.isEqual(fingerprint.toByteArray(), expected.toByteArray())) {
      HostKeyRepository.OK
    } else {
      HostKeyRepository.CHANGED
    }
  }

  override fun add(hostkey: HostKey?, ui: UserInfo?) = Unit
  override fun remove(host: String?, type: String?) = Unit
  override fun remove(host: String?, type: String?, key: ByteArray?) = Unit
  override fun getKnownHostsRepositoryID() = "Nexo host fingerprint"
  override fun getHostKey(): Array<HostKey> = emptyArray()
  override fun getHostKey(host: String?, type: String?): Array<HostKey> = emptyArray()
}

private fun ssh(config: Map<String, String>, task: String): Map<String, Any> {
  val (host, port) = config.endpoint()
  val command = sshTasks[task] ?: throw IllegalArgumentException("Acción SSH no válida.")
  val pin = config.value("fingerprint")
  require(Regex("SHA256:[A-Za-z0-9+/]{43}").matches(pin)) { "Introduce la huella ECDSA del servidor." }
  val jsch = JSch()
  jsch.setHostKeyRepository(FingerprintPin(pin))
  val secret = config.value("secret")
  val useKey = secret.startsWith("-----BEGIN ")
  if (useKey) {
    jsch.addIdentity("Nexo", (secret.trimEnd() + "\n").toByteArray(), null, null)
  }
  val session = jsch.getSession(config.value("user"), host, port)
  try {
    if (!useKey) session.setPassword(secret)
    session.setConfig("PreferredAuthentications", if (useKey) "publickey" else "password")
    session.setConfig("StrictHostKeyChecking", "yes")
    session.setConfig("server_host_key", "ecdsa-sha2-nistp256,ecdsa-sha2-nistp384,ecdsa-sha2-nistp521")
    session.setServerAliveInterval(15000)
    session.connect(12000)
    val channel = session.openChannel("exec") as ChannelExec
    try {
      channel.setCommand("$command 2>&1")
      channel.setInputStream(null)
      val capture = ByteArrayOutputStream()
      val buffer = ByteArray(8192)
      val input = channel.inputStream
      channel.connect(12000)
      val deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(if (task == "update") 240 else 25)
      var truncated = false
      while (true) {
        if (System.nanoTime() >= deadline) {
          throw IllegalStateException("SSH agotó el tiempo de espera. Comprueba el estado antes de repetir la acción.")
        }
        if (input.available() > 0) {
          val count = input.read(buffer, 0, minOf(buffer.size, input.available()))
          if (count < 0) break
          val remaining = 65536 - capture.size()
          if (count > remaining) truncated = true
          if (remaining > 0) capture.write(buffer, 0, minOf(count, remaining))
        } else if (channel.isClosed) {
          break
        } else {
          Thread.sleep(50)
        }
      }
      return mapOf("exitCode" to channel.exitStatus, "output" to capture.toString("UTF-8"), "truncated" to truncated)
    } finally {
      channel.disconnect()
    }
  } finally {
    session.disconnect()
    jsch.removeAllIdentity()
  }
}

class NexoNetworkModule : Module() {
  private fun cacheDir(): File = appContext.reactContext?.cacheDir
    ?: throw IllegalStateException("El almacenamiento de la app no está disponible.")

  override fun definition() = ModuleDefinition {
    Name("NexoNetwork")

    AsyncFunction("ssh") { profile: Map<String, String>, task: String ->
      ssh(profile, task)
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

    AsyncFunction("smbDownload") { profile: Map<String, String>, path: List<String> ->
      val remotePath = checkedPath(path)
      require(path.isNotEmpty()) { "Selecciona un archivo." }
      val directory = File.createTempFile("nexo-smb-", ".tmp", cacheDir())
      check(directory.delete() && directory.mkdir()) { "No se pudo preparar la descarga." }
      val target = File(directory, path.last())
      try {
        withShare(profile) { share ->
          share.openFile(remotePath, setOf(AccessMask.GENERIC_READ), null, SMB2ShareAccess.ALL,
            SMB2CreateDisposition.FILE_OPEN, setOf(SMB2CreateOptions.FILE_NON_DIRECTORY_FILE)).use { file ->
            val size = file.getFileInformation(FileStandardInformation::class.java).endOfFile
            val buffer = ByteArray(64 * 1024)
            target.outputStream().buffered().use { output ->
              var offset = 0L
              while (offset < size) {
                val length = minOf(buffer.size.toLong(), size - offset).toInt()
                val count = file.read(buffer, offset, 0, length)
                check(count > 0) { "El archivo cambió durante la descarga." }
                output.write(buffer, 0, count)
                offset += count
              }
            }
          }
        }
        Uri.fromFile(target).toString()
      } catch (error: Exception) {
        directory.deleteRecursively()
        throw error
      }
    }

    AsyncFunction("smbUpload") { profile: Map<String, String>, path: List<String>, uri: String ->
      require(path.isNotEmpty()) { "Selecciona un archivo." }
      val remotePath = checkedPath(path)
      val sourceUri = Uri.parse(uri)
      require(sourceUri.scheme == "file") { "Selecciona el archivo desde el selector de Android." }
      val source = File(requireNotNull(sourceUri.path)).canonicalFile
      require(source.path.startsWith(cacheDir().canonicalPath + File.separator) && source.isFile) {
        "El archivo seleccionado no está disponible."
      }
      withShare(profile) { share ->
        // A failed copy leaves no partial file under the requested name.
        val temporary = checkedPath(path.dropLast(1) + ".nexo-${java.util.UUID.randomUUID()}.upload")
        var created = false
        try {
          share.openFile(temporary, setOf(AccessMask.GENERIC_WRITE, AccessMask.DELETE), null, SMB2ShareAccess.ALL,
            SMB2CreateDisposition.FILE_CREATE, setOf(SMB2CreateOptions.FILE_NON_DIRECTORY_FILE)).use { file ->
            created = true
            source.inputStream().use { input -> file.outputStream.use { output -> input.copyTo(output) } }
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
