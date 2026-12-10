import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";

type ModuleLoader = {
  _load: (request: string, parent: NodeModule | null, isMain: boolean) => unknown;
};

const NodeModule = require("node:module") as ModuleLoader;
const originalLoad = NodeModule._load;

let mockOs: "android" | "ios" | "web" = "android";
let mockKeyboardVisible = false;
let dismissCalls = 0;

let keyboardModule: typeof import("../keyboard");

describe("keyboard utilities", () => {
  before(() => {
    NodeModule._load = function patchedLoad(
      request: string,
      parent: NodeModule | null,
      isMain: boolean
    ) {
      if (request === "react-native") {
        return {
          Platform: {
            get OS() {
              return mockOs;
            },
          },
          Keyboard: {
            isVisible: () => mockKeyboardVisible,
            dismiss: () => {
              dismissCalls += 1;
              mockKeyboardVisible = false;
            },
          },
        };
      }
      return originalLoad.call(this, request, parent, isMain);
    };

    delete require.cache[require.resolve("../keyboard")];
    keyboardModule = require("../keyboard");
  });

  after(() => {
    NodeModule._load = originalLoad;
  });

  beforeEach(() => {
    mockOs = "android";
    mockKeyboardVisible = false;
    dismissCalls = 0;
  });

  it("returns 0 fallback padding when OS resize already shrank modal container", () => {
    const padding = keyboardModule.computeModalKeyboardFallbackPadding({
      closedHeight: 820,
      currentHeight: 520,
      keyboardHeight: 300,
    });
    assert.equal(padding, 0);

    // Within 12px rounding tolerance should still avoid pulsing padding
    const tolerated = keyboardModule.computeModalKeyboardFallbackPadding({
      closedHeight: 820,
      currentHeight: 530,
      keyboardHeight: 300,
    });
    assert.equal(tolerated, 0);
  });

  it("returns full or partial fallback padding when OS did not resize container", () => {
    const edgeToEdge = keyboardModule.computeModalKeyboardFallbackPadding({
      closedHeight: 820,
      currentHeight: 820,
      keyboardHeight: 290,
    });
    assert.equal(edgeToEdge, 290);

    const partial = keyboardModule.computeModalKeyboardFallbackPadding({
      closedHeight: 820,
      currentHeight: 720,
      keyboardHeight: 290,
    });
    assert.equal(partial, 190);

    assert.equal(
      keyboardModule.computeModalKeyboardFallbackPadding({
        closedHeight: 820,
        currentHeight: 820,
        keyboardHeight: 0,
      }),
      0
    );
  });

  it("computes negative translateY compensation only when height expands significantly", () => {
    // Keyboard dismissing: container expands back 520 -> 820
    const delta = keyboardModule.computeResizeCompensationDelta({
      previousHeight: 520,
      nextHeight: 820,
      closedHeight: 820,
    });
    assert.equal(delta, -300);

    // Keyboard opening: container shrinks 820 -> 520 -> no downward compensation
    assert.equal(
      keyboardModule.computeResizeCompensationDelta({
        previousHeight: 820,
        nextHeight: 520,
        closedHeight: 820,
      }),
      0
    );

    // Micro system-bar adjustment below threshold -> ignored
    assert.equal(
      keyboardModule.computeResizeCompensationDelta({
        previousHeight: 780,
        nextHeight: 820,
        closedHeight: 820,
      }),
      0
    );
  });

  it("executes immediately when keyboard is already hidden", () => {
    let blurCalls = 0;
    let actionCalls = 0;
    mockKeyboardVisible = false;

    const timer = keyboardModule.runAfterKeyboardDismiss(
      () => {
        actionCalls += 1;
      },
      {
        inputRef: { current: { blur: () => { blurCalls += 1; } } },
      }
    );

    assert.equal(timer, null);
    assert.equal(blurCalls, 1);
    assert.equal(dismissCalls, 1);
    assert.equal(actionCalls, 1);
  });

  it("waits cleanly for IME dismiss grace window before unmounting visible input", async () => {
    let blurCalls = 0;
    let actionCalls = 0;
    mockKeyboardVisible = true;

    const timer = keyboardModule.runAfterKeyboardDismiss(
      () => {
        actionCalls += 1;
      },
      {
        delayMs: 25,
        inputRef: { current: { blur: () => { blurCalls += 1; } } },
      }
    );

    assert.ok(timer !== null);
    assert.equal(blurCalls, 1);
    assert.equal(dismissCalls, 1);
    assert.equal(actionCalls, 0);

    await new Promise((resolve) => setTimeout(resolve, 45));
    assert.equal(actionCalls, 1);
  });
});
