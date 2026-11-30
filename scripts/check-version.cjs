const { execFileSync } = require('node:child_process');
const { version } = require('../package.json');
const { expo } = require('../app.json');

function checkVersion(previousTag) {
  if (!/^\d+\.\d+\.\d+$/.test(version) || version !== expo.version) {
    throw new Error('package.json y app.json deben declarar la misma versión X.Y.Z.');
  }
  if (!Number.isSafeInteger(expo.android.versionCode) || expo.android.versionCode < 1) {
    throw new Error('android.versionCode debe ser un entero positivo.');
  }
  if (previousTag) {
    if (!/^v\d+\.\d+\.\d+$/.test(previousTag)) {
      throw new Error('La publicación anterior debe tener una etiqueta vX.Y.Z.');
    }
    const previousConfig = JSON.parse(execFileSync('git', ['show', 'refs/tags/' + previousTag + ':app.json'], { encoding: 'utf8' }));
    const previousParts = previousTag.slice(1).split('.').map(Number);
    const firstChange = version.split('.').map(Number).findIndex((part, index) => part !== previousParts[index]);
    if (firstChange === -1 || Number(version.split('.')[firstChange]) < previousParts[firstChange]) {
      throw new Error('La versión debe avanzar respecto de ' + previousTag + '.');
    }
    if (expo.android.versionCode <= previousConfig.expo.android.versionCode) {
      throw new Error('android.versionCode debe aumentar en cada publicación.');
    }
  }
  return version;
}

try {
  console.log(checkVersion(process.argv[2]));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
