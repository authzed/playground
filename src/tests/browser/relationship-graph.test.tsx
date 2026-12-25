import { parse } from "@authzed/spicedb-parser-js";
import { beforeEach, describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page, userEvent } from "vitest/browser";

import RelationshipGraph from "../../components/visualizer/RelationshipGraph";
import "../../index.css";
import { parseRelationships } from "../../spicedb-common/parsing";

const schema = parse(`
definition user {}

definition environment {
  relation direct_deployer: user
  relation approver: user
}
`).schema!;

const PRODUCTION_TO_ALICE = "Edge from environment:production to user:alice";

function renderGraph(relationships: string) {
  return render(
    <div style={{ width: 800, height: 600 }}>
      <RelationshipGraph schema={schema} relationships={parseRelationships(relationships)} />
    </div>,
  );
}

describe("RelationshipGraph edges", () => {
  beforeEach(async () => {
    await page.viewport(900, 700);
  });

  it("lists every relation between the same two objects on a single edge", async () => {
    const screen = await renderGraph(
      `environment:production#direct_deployer@user:alice
environment:production#approver@user:alice
environment:production#approver@user:bob`,
    );

    await expect.element(screen.getByLabelText(PRODUCTION_TO_ALICE)).toBeInTheDocument();
    expect(screen.getByLabelText(PRODUCTION_TO_ALICE).elements()).toHaveLength(1);
    expect(
      screen
        .getByRole("listitem")
        .elements()
        .map((el) => el.textContent),
    ).toEqual(["direct_deployer", "approver"]);
  });

  it("shows the details of every relationship when hovering the edge label", async () => {
    const screen = await renderGraph(
      `environment:production#direct_deployer@user:alice[on_call]
environment:production#approver@user:alice[expiration:2030-01-02T03:04:05Z]`,
    );

    await userEvent.hover(screen.getByText("direct_deployer"));

    await expect.element(screen.getByText("on_call")).toBeInTheDocument();
    await expect.element(screen.getByText("2030-01-02T03:04:05.000Z")).toBeInTheDocument();
  });

  it("shows a relation once when the same relationship is repeated", async () => {
    const screen = await renderGraph(
      `environment:production#approver@user:alice
environment:production#approver@user:alice[on_call]`,
    );

    await expect.element(screen.getByLabelText(PRODUCTION_TO_ALICE)).toBeInTheDocument();
    expect(screen.container.querySelector(".react-flow__edgelabel-renderer")?.textContent).toBe(
      "approver",
    );
  });
});
