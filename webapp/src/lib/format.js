export function gcPercent(seq) {
  if (!seq) return 0;
  let gc = 0;
  for (const base of seq) if (base === "G" || base === "C") gc += 1;
  return (100 * gc) / seq.length;
}

export function downloadFasta(dna, name = "synapse_construct") {
  if (!dna) return;
  const lines = dna.match(/.{1,80}/g) || [];
  const text = `>${name}\n${lines.join("\n")}\n`;
  const blob = new Blob([text], { type: "text/plain" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${name}.fasta`;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function formatBp(value) {
  return Number(value || 0).toLocaleString();
}
