import { describe, expect, it } from "vitest";
import { createComposeWindowOpener } from "./compose-window-opener";

/** A load the test settles by hand, and a log of what the opener reported. */
function setup() {
  const loads: { resolve: (w: string) => void; reject: (e: unknown) => void }[] = [];
  const log: string[] = [];
  let focused = "fab";
  const opener = createComposeWindowOpener<string, string>({
    load: () => new Promise<string>((resolve, reject) => loads.push({ resolve, reject })),
    captureOpener: () => focused,
    onLoaded: (window, payload) => log.push(`loaded ${window} ${payload?.kudoId ?? "create"}`),
    onFailed: () => log.push("failed"),
  });
  return { opener, loads, log, focus: (el: string) => (focused = el) };
}

describe("createComposeWindowOpener", () => {
  it("a second request while the window loads keeps the first payload and the first opener (W3)", async () => {
    const { opener, loads, log, focus } = setup();
    const first = opener.open({ kudoId: "k1" });
    focus("pencil");
    const second = opener.open({ kudoId: "k2" });
    expect(loads).toHaveLength(1); // joined the pending load
    loads[0]!.resolve("Modal");
    expect(await first).toBe(true);
    expect(await second).toBe(true);
    expect(log).toEqual(["loaded Modal k1"]);
    expect(opener.closed()).toBe("fab");
    expect(opener.closed()).toBeNull(); // given back once
  });

  it("a request while the window is open changes nothing; after it closes a new request opens afresh", async () => {
    const { opener, loads, log, focus } = setup();
    const first = opener.open();
    loads[0]!.resolve("Modal");
    await first;
    focus("hover-card");
    expect(await opener.open({ kudoId: "k9" })).toBe(true);
    expect(loads).toHaveLength(1);
    expect(log).toEqual(["loaded Modal create"]);
    expect(opener.closed()).toBe("fab");

    const again = opener.open({ kudoId: "k9" });
    loads[1]!.resolve("Modal");
    await again;
    expect(log).toEqual(["loaded Modal create", "loaded Modal k9"]);
    expect(opener.closed()).toBe("hover-card");
  });

  it("a failed load reports it; retry loads the same request again and keeps its opener (W2)", async () => {
    const { opener, loads, log, focus } = setup();
    const first = opener.open({ kudoId: "k1" });
    loads[0]!.reject(new Error("ChunkLoadError"));
    expect(await first).toBe(false);
    expect(log).toEqual(["failed"]);
    focus("retry-button"); // focus is on the error's Retry button when it is pressed
    const again = opener.retry();
    expect(loads).toHaveLength(2);
    loads[1]!.resolve("Modal");
    expect(await again).toBe(true);
    expect(log).toEqual(["failed", "loaded Modal k1"]);
    expect(opener.closed()).toBe("fab");
  });

  it("retry without a failed request does nothing; a new request after a failure captures a new opener", async () => {
    const { opener, loads, focus } = setup();
    expect(await opener.retry()).toBe(false);
    const first = opener.open();
    loads[0]!.reject(new Error("offline"));
    await first;
    focus("board-pill");
    const second = opener.open();
    loads[1]!.resolve("Modal");
    await second;
    expect(opener.closed()).toBe("board-pill");
  });
});
