type Wallet = {
  request: (input: { method: string; params?: string[] }) => Promise<unknown>;
};
export async function signIn() {
  const ethereum = (window as Window & { ethereum?: Wallet }).ethereum;
  if (!ethereum) throw Error("WALLET");
  const accounts = await ethereum.request({ method: "eth_requestAccounts" });
  const address = Array.isArray(accounts)
    ? String(accounts[0]).toLowerCase()
    : "";
  if (!/^0x[0-9a-f]{40}$/.test(address)) throw Error();
  const chain = Number(await ethereum.request({ method: "eth_chainId" }));
  const signal = AbortSignal.timeout(58000);
  const request = (method: string, body: object) =>
    fetch("/api/session/wallet", {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      redirect: "error",
      signal,
    });
  const response = await request("POST", { address, chain });
  if (!response.ok || !response.body) throw Error();
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let pending = "",
    signed = false;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) throw Error();
      pending += value;
      if (pending.length > 4096) throw Error();
      while (pending.includes("\n")) {
        const split = pending.indexOf("\n");
        const data = JSON.parse(pending.slice(0, split));
        pending = pending.slice(split + 1);
        if (data.error) throw Error();
        if (
          signed &&
          data.verified === true &&
          /^sp1\.[\w-]{43}$/.test(data.token)
        )
          return String(data.token);
        const prefix = `${location.host} wants you to sign in with your Ethereum account:\n${address}\n\n\nURI: ${location.origin}\nVersion: 1\nChain ID: ${chain}\n`;
        if (
          signed ||
          typeof data.message !== "string" ||
          !data.message.startsWith(prefix) ||
          !/^Nonce: 0x[a-f0-9]{64}\nIssued At: [0-9TZ:.-]+\nExpiration Time: [0-9TZ:.-]+$/.test(
            data.message.slice(prefix.length),
          )
        )
          throw Error();
        const hex = Array.from(new TextEncoder().encode(data.message), (n) =>
          n.toString(16).padStart(2, "0"),
        ).join("");
        const signature = await ethereum.request({
          method: "personal_sign",
          params: ["0x" + hex, address],
        });
        if (!(await request("PUT", { id: data.id, signature })).ok)
          throw Error();
        signed = true;
      }
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
}
