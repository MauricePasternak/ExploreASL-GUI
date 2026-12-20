import { TestMantineProvider as MantineProvider } from "../../test/render";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";

import OrderAliasTable from "./SessionRunOrder";

afterEach(cleanup);

describe("OrderAliasTable", () => {
  it("shows portable collision errors for both Run aliases", () => {
    render(
      <MantineProvider env="test">
        <OrderAliasTable
          aliases={[
            { captured: "one", alias: "ASL", index: 1 },
            { captured: "two", alias: "asl", index: 2 },
          ]}
          onAliasesChange={() => {}}
          emptyMessage="empty"
          description="desc"
          emptyTestId="empty"
          tableTestId="run-order-table"
          validationField="runAlias"
        />
      </MantineProvider>,
    );
    expect(screen.getByTestId("run-order-table-error-one")).toBeInTheDocument();
    expect(screen.getByTestId("run-order-table-error-two")).toBeInTheDocument();
  });

  it("keeps unsafe aliases until a suggestion is accepted", async () => {
    let aliases = [{ captured: "one", alias: "FOO/BAR", index: 1 }];
    const onAliasesChange = (next: typeof aliases) => {
      aliases = next;
    };
    render(
      <MantineProvider env="test">
        <OrderAliasTable
          aliases={aliases}
          onAliasesChange={onAliasesChange}
          emptyMessage="empty"
          description="desc"
          emptyTestId="empty"
          tableTestId="session-order-table"
          validationField="session"
        />
      </MantineProvider>,
    );
    expect(screen.getByTestId("session-order-table-error-one")).toBeInTheDocument();
    await userEvent.click(screen.getByTestId("session-order-table-suggestion-one"));
    expect(aliases[0].alias).toBe("FOOBAR");
  });

  it("requires explicit alphanumeric session aliases and suggests a non-colliding label", async () => {
    const aliases = [
      { captured: "follow-up", alias: "follow-up", index: 1 },
      { captured: "second.visit", alias: "followup", index: 2 },
    ];
    let next = aliases;
    render(
      <MantineProvider env="test">
        <OrderAliasTable
          aliases={aliases}
          onAliasesChange={(value) => {
            next = value;
          }}
          emptyMessage="empty"
          description="desc"
          emptyTestId="empty"
          tableTestId="session-order-table"
          validationField="session"
        />
      </MantineProvider>,
    );
    expect(screen.getByLabelText("Target label for follow-up")).toHaveValue("follow-up");
    expect(screen.getByTestId("session-order-table-error-follow-up")).toHaveTextContent("ASCII");
    expect(screen.queryByTestId("session-order-table-error-second-visit")).not.toBeInTheDocument();
    expect(next).toBe(aliases);
    await userEvent.click(screen.getByTestId("session-order-table-suggestion-follow-up"));
    expect(next[0]).toEqual({ captured: "follow-up", alias: "followup2", index: 1 });
  });
});
