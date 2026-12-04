// Login / logout via copyparty's existing multipart auth posts
// (copyparty/web/splash.html): act=login sets the cppwd cookie; the
// reply page says "hi <user>" on success. When the server has shares
// enabled it requires cppwd before uname, so fall back if the first
// attempt is rejected for field order.
async function postLogin(fields: [string, string][]): Promise<string> {
  const fd = new FormData();
  for (const [k, v] of fields) fd.append(k, v);
  const text = await (await fetch("/", { method: "POST", body: fd })).text();
  const m = text.match(/hi ([^<]+)/);
  if (m) return m[1].trim();
  if (text.includes('expected field "cppwd"')) return "RETRY";
  throw new Error("Wrong username or password");
}

export async function login(uname: string, pwd: string): Promise<string> {
  let got = await postLogin(
    uname
      ? [["act", "login"], ["uname", uname], ["cppwd", pwd], ["uhash", "x"]]
      : [["act", "login"], ["cppwd", pwd], ["uhash", "x"]],
  );
  if (got === "RETRY") {
    // server wants cppwd first (e.g. shares enabled): retry without
    // uname so the sequential multipart parser sees its expected order
    got = await postLogin([["act", "login"], ["cppwd", pwd], ["uhash", "x"]]);
  }
  return got;
}

export async function logout(): Promise<void> {
  const fd = new FormData();
  fd.append("act", "logout");
  await fetch("/", { method: "POST", body: fd });
}
