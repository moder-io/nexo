package expo.modules.nexonetwork

import java.io.IOException
import java.util.concurrent.TimeUnit
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class SmbDownloadCacheTest {
  @get:Rule val temporary = TemporaryFolder()

  @Test fun removesPartialDownloadsOnFailure() {
    assertThrows(IOException::class.java) {
      cacheSmbDownload(temporary.root, "document.txt") {
        it.writeText("partial")
        throw IOException("Transfer interrupted")
      }
    }
    assertTrue(temporary.root.listFiles().orEmpty().isEmpty())
  }

  @Test fun expiresOnlyOldSmbDownloads() {
    val old = cacheSmbDownload(temporary.root, "old.txt") { it.writeText("old") }
    val recent = cacheSmbDownload(temporary.root, "recent.txt") { it.writeText("recent") }
    val unrelated = temporary.newFolder("other-cache")
    val now = System.currentTimeMillis()
    val yesterday = now - TimeUnit.HOURS.toMillis(25)
    assertTrue(old.parentFile!!.setLastModified(yesterday))
    assertTrue(unrelated.setLastModified(yesterday))

    pruneSmbDownloads(temporary.root, now)

    assertFalse(old.parentFile!!.exists())
    assertEquals("recent", recent.readText())
    assertTrue(unrelated.exists())
  }
}
