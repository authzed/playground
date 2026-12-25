import { parseSchema } from "@authzed/spicedb-parser-js";
import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { userEvent } from "vitest/browser";

import TenantGraph from "@/components/visualizer/TenantGraph";

const schema = parseSchema(`definition user {}

definition document {
  relation viewer: user
}`);

// With no relationships, only the relationship graph renders this message.
const relationshipGraphMessage = /No relationships to visualize/;

async function renderVisualizer() {
  const screen = await render(
    <div style={{ width: 600, height: 400 }}>
      <TenantGraph schema={schema} relationships={[]} />
    </div>,
  );
  return {
    screen,
    group: screen.getByRole("group", { name: "Visualizer view" }),
    relationshipToggle: screen.getByRole("radio", { name: "Relationships" }),
    schemaToggle: screen.getByRole("radio", { name: "Schema" }),
  };
}

describe("visualizer view toggle", () => {
  it("shows a text label for each view", async () => {
    const { group, relationshipToggle, schemaToggle } = await renderVisualizer();

    await expect.element(group).toBeVisible();
    await expect.element(relationshipToggle).toHaveTextContent("Relationships");
    await expect.element(schemaToggle).toHaveTextContent("Schema");
  });

  it("switches views by mouse and keyboard", async () => {
    const { screen, relationshipToggle, schemaToggle } = await renderVisualizer();

    await expect.element(relationshipToggle).toBeChecked();
    await expect.element(screen.getByText(relationshipGraphMessage)).toBeVisible();

    await schemaToggle.click();
    await expect.element(schemaToggle).toBeChecked();
    await expect.element(relationshipToggle).not.toBeChecked();
    await expect.element(screen.getByText(relationshipGraphMessage)).not.toBeInTheDocument();

    await userEvent.keyboard("{ArrowLeft}");
    await expect.element(relationshipToggle).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    await expect.element(relationshipToggle).toBeChecked();
    await expect.element(screen.getByText(relationshipGraphMessage)).toBeVisible();
  });

  it("keeps the current view when its toggle is clicked again", async () => {
    const { screen, relationshipToggle } = await renderVisualizer();

    await relationshipToggle.click();
    await expect.element(relationshipToggle).toBeChecked();
    await expect.element(screen.getByText(relationshipGraphMessage)).toBeVisible();
  });
});
