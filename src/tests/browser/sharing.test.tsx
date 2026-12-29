import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, renderHook } from "vitest-browser-react";

import { DataStoreItemKind, usePlaygroundDatastore } from "@/services/datastore";

import { mountPlayground } from "./helpers";

const DOCUMENT = "edited-document";

// Stores a document that has diverged from its baseline, so that loading an
// example over it asks for confirmation first.
const seedModifiedDocument = async () => {
  const { result } = await renderHook(() => usePlaygroundDatastore());
  const store = result.current;
  store.load({
    schema: "definition user {}\n",
    relationshipsYaml: "",
    assertionsYaml: "",
    verificationYaml: "",
  });
  store.setBaseline("example", DOCUMENT);
  store.update(store.getSingletonByKind(DataStoreItemKind.SCHEMA), "definition edited {}\n");
};

const openDiscardDialog = async () => {
  await seedModifiedDocument();
  const screen = await mountPlayground();
  await screen.getByRole("button", { name: DOCUMENT }).click();
  await screen.getByRole("menuitem").first().click();
  return screen.getByRole("alertdialog");
};

describe("Sharing", () => {
  beforeEach(() => localStorage.clear());

  afterEach(async () => {
    // Unmount first: clearing the stored document while the playground is still
    // mounted intermittently surfaces an unhandled cancellation from the editor.
    await cleanup();
    localStorage.clear();
    vi.unstubAllEnvs();
  });

  describe("without a share endpoint", () => {
    beforeEach(() => {
      vi.stubEnv("VITE_SHARE_API_ENDPOINT", undefined);
    });

    it("hides the Share button", async () => {
      const screen = await mountPlayground();
      expect(screen.getByRole("button", { name: "Share", exact: true }).elements()).toHaveLength(0);
    });

    it("does not suggest sharing before discarding changes", async () => {
      const dialog = await openDiscardDialog();
      await expect.element(dialog).toHaveTextContent("Consider Download first to keep a copy.");
    });
  });

  describe("with a share endpoint", () => {
    beforeEach(() => {
      vi.stubEnv("VITE_SHARE_API_ENDPOINT", "https://share.example.com");
    });

    it("shows the Share button", async () => {
      const screen = await mountPlayground();
      await expect
        .element(screen.getByRole("button", { name: "Share", exact: true }))
        .toBeVisible();
    });

    it("suggests sharing before discarding changes", async () => {
      const dialog = await openDiscardDialog();
      await expect
        .element(dialog)
        .toHaveTextContent("Consider Share or Download first to keep a copy.");
    });
  });
});
