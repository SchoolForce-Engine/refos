export function downloadSource() {
  const blob = new Blob(['CrystOS Live System'], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'crystos-info.txt';
  a.click();
  URL.revokeObjectURL(url);
}
