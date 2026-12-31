import { parse } from "@authzed/spicedb-parser-js";
import { beforeEach, describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page, userEvent } from "vitest/browser";

import RelationshipGraph from "../../components/visualizer/RelationshipGraph";
import SchemaGraph from "../../components/visualizer/SchemaGraph";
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

  it.each([
    { count: 5, listed: ["rel1", "rel2", "rel3", "rel4", "rel5"], more: null },
    { count: 6, listed: ["rel1", "rel2", "rel3", "rel4"], more: "+2 more" },
  ])("limits the label of an edge with $count relations", async ({ count, listed, more }) => {
    const screen = await renderGraph(
      Array.from({ length: count }, (_, i) => `environment:production#rel${i + 1}@user:alice`).join(
        "\n",
      ),
    );

    await expect.element(screen.getByText("Relations:")).toBeInTheDocument();
    expect(
      screen
        .getByRole("listitem")
        .elements()
        .map((el) => el.textContent),
    ).toEqual(listed);
    expect(screen.getByText(/^\+\d+ more$/).query()?.textContent ?? null).toBe(more);

    // The tooltip still has every relation.
    await userEvent.hover(screen.getByText("Relations:"));
    await expect
      .poll(() =>
        screen
          .getByText("Relation:")
          .elements()
          .map((el) => el.nextElementSibling?.textContent),
      )
      .toEqual(Array.from({ length: count }, (_, i) => `rel${i + 1}`));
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

describe("SchemaGraph edges", () => {
  it("lists every relation, as there is no tooltip to show hidden ones", async () => {
    const relations = Array.from({ length: 6 }, (_, i) => `rel${i + 1}`);
    const relationships = parseRelationships("environment:production#rel1@user:alice");
    const { schema } = parse(`
definition user {}

definition environment {
${relations.map((name) => `  relation ${name}: user`).join("\n")}
}
`);

    const screen = await render(
      <div style={{ width: 800, height: 600 }}>
        <SchemaGraph schema={schema!} relationships={relationships} />
      </div>,
    );

    await expect.element(screen.getByText("Relations:")).toBeInTheDocument();
    expect(
      screen
        .getByRole("listitem")
        .elements()
        .map((el) => el.textContent),
    ).toEqual(relations);
  });
});
