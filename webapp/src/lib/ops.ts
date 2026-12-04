// Move/copy/rename via the same endpoints the legacy UI uses:
// POST <src>?move=<dst> and POST <src>?copy=<dst> (empty body),
// which answer 201 on success.

export async function moveItem(srcPath: string, dstVPath: string): Promise<void> {
  await postCpmv(srcPath, "move", dstVPath);
}

export async function copyItem(srcPath: string, dstVPath: string): Promise<void> {
  await postCpmv(srcPath, "copy", dstVPath);
}

export async function renameItem(srcPath: string, newName: string, curDir: string): Promise<void> {
  const dst = (curDir.endsWith("/") ? curDir : curDir + "/") + newName;
  await moveItem(srcPath, dst);
}

async function postCpmv(srcPath: string, op: "move" | "copy", dstVPath: string): Promise<void> {
  const akey = Math.random().toString(36).slice(2, 11);
  const dst = encodeURIComponent(dstVPath.replace(/^\//, ""));
  const res = await fetch(`${srcPath}?${op}=${dst}&akey=${akey}`, {
    method: "POST",
    credentials: "same-origin",
  });
  const text = await res.text();
  if (res.status !== 201 || text.toLowerCase().includes("error")) {
    throw new Error(text.slice(0, 200) || `${op} failed: HTTP ${res.status}`);
  }
}
