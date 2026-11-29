package expo.modules.nexonetwork

import java.io.File
import java.util.concurrent.TimeUnit

private val downloadLifetime = TimeUnit.HOURS.toMillis(24)
private val downloadDirectory = Regex("""nexo-smb-[0-9]+\.tmp""")

internal fun pruneSmbDownloads(cache: File, now: Long = System.currentTimeMillis()) {
  val cutoff = now - downloadLifetime
  cache.listFiles()?.forEach { directory ->
    if (downloadDirectory.matches(directory.name) && directory.isDirectory && directory.lastModified() <= cutoff) {
      directory.deleteRecursively()
    }
  }
}

internal fun cacheSmbDownload(cache: File, name: String, download: (File) -> Unit): File {
  val directory = File.createTempFile("nexo-smb-", ".tmp", cache)
  check(directory.delete() && directory.mkdir()) { "No se pudo preparar la descarga." }
  val target = File(directory, name)
  try {
    download(target)
    // The receiving app may open the shared URI after the Android chooser returns.
    directory.setLastModified(System.currentTimeMillis())
    return target
  } catch (error: Exception) {
    directory.deleteRecursively()
    throw error
  }
}
