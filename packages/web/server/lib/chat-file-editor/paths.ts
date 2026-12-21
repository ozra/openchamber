import path from 'node:path';

export function validWindowsPath(name: string) {
  const tail = name.replace(/^[a-zA-Z]:[\\/]/, '');
  if (!name || /^[\\/]/.test(tail) || /[\p{Cc}\p{Cf}<>:"|?*]/u.test(tail)) return false;
  return tail.split(/[\\/]/).every(part => part === '.' || part === '..' || (
    !/[. ]$/.test(part)
    && !/^(?:con|prn|aux|nul|conin\$|conout\$|(?:com|lpt)[0-9¹²³]) *(?:\.|$)/i.test(part)
  ));
}

export function validEditorPath(name: string) {
  if (name.trim() !== name) return false;
  return process.platform === 'win32' ? validWindowsPath(name) : !/[\p{Cc}\p{Cf}\\]|^[a-z][\w+.-]*:/iu.test(name);
}

export function validDirectory(directory: string) {
  return path.isAbsolute(directory) && (process.platform !== 'win32' || validWindowsPath(directory));
}
