import { describe, expect, it } from "vitest";
import yaml from "yaml";

import { parseValidationYAML } from "../spicedb-common/validationfileformat";

import { DataStoreItemKind, EphemeralDataStore } from "./datastore";
import { createValidationYAML } from "./validationfileformat";

describe("validation YAML download and upload", () => {
  it("keeps every kind of assertion", () => {
    const assertions = {
      assertTrue: ["document:firstdoc#view@user:fred"],
      assertCaveated: ["document:firstdoc#view@user:tom"],
      assertFalse: ['document:firstdoc#view@user:tom with {"current": 500}'],
    };
    const store = new EphemeralDataStore();
    store.load({
      schema: "definition user {}",
      relationshipsYaml: "",
      assertionsYaml: yaml.stringify(assertions, { lineWidth: 0 }),
      verificationYaml: "{}",
    });

    const uploaded = parseValidationYAML(createValidationYAML(store));
    if ("message" in uploaded) {
      throw new Error(uploaded.message);
    }

    const reloaded = new EphemeralDataStore();
    reloaded.loadFromParsed(uploaded);
    expect(
      yaml.parse(reloaded.getSingletonByKind(DataStoreItemKind.ASSERTIONS).editableContents!),
    ).toEqual(assertions);
  });
});
