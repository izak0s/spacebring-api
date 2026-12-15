import { describe, expect, it, vi } from "vitest";
import { type EntityCandidate, resolveEntities } from "../codegen/facade/entities.js";
import type { TreeNode } from "../codegen/facade/tree.js";

const makeNode = (): TreeNode => ({ methods: [], children: new Map() });

function candidate(namespace: string[], base: string, expr: string, opId = `get${base}`): EntityCandidate {
  return {
    node: makeNode(),
    root: namespace[0],
    namespace,
    base,
    expr,
    priority: 0,
    opId,
  };
}

describe("resolveEntities", () => {
  it("keeps the canonical root name when a root resource clashes with a nested resource", () => {
    const rootMembership = candidate(["memberships"], "Membership", "RootMembershipExpr", "getMembership");
    const communityMembership = candidate(
      ["community", "memberships"],
      "Membership",
      "CommunityMembershipExpr",
      "getCommunityMembership",
    );

    const resolved = resolveEntities([rootMembership, communityMembership]);

    expect(resolved.get(rootMembership.node)?.get("Membership")?.name).toBe("Membership");
    expect(resolved.get(communityMembership.node)?.get("Membership")?.name).toBe("CommunityMembership");
  });

  it("qualifies both sides of a symmetric clash", () => {
    const benefitCategory = candidate(["benefits", "categories"], "Category", "BenefitCategoryExpr", "getBenefitCategory");
    const shopCategory = candidate(["shop", "categories"], "Category", "ShopCategoryExpr", "getShopCategory");

    const resolved = resolveEntities([benefitCategory, shopCategory]);

    expect(resolved.get(benefitCategory.node)?.get("Category")?.name).toBe("BenefitCategory");
    expect(resolved.get(shopCategory.node)?.get("Category")?.name).toBe("ShopCategory");
  });

  it("resolves multi-level nested clashes progressively", () => {
    const rootItem = candidate(["items"], "Item", "RootItemExpr", "getItem");
    const orderItem = candidate(["orders", "items"], "Item", "OrderItemExpr", "getOrderItem");
    const shopOrderItem = candidate(["shop", "orders", "items"], "Item", "ShopOrderItemExpr", "getShopOrderItem");

    const resolved = resolveEntities([rootItem, orderItem, shopOrderItem]);

    expect(resolved.get(rootItem.node)?.get("Item")?.name).toBe("Item");
    expect(resolved.get(orderItem.node)?.get("Item")?.name).toBe("OrderItem");
    expect(resolved.get(shopOrderItem.node)?.get("Item")?.name).toBe("ShopOrderItem");
  });

  it("shares a single entity alias across nodes in the same root with matching base and expr", () => {
    const a = candidate(["support", "tickets"], "Activity", "ActivityExpr", "getTicketActivity");
    const b = candidate(["support", "activities"], "Activity", "ActivityExpr", "listActivities");

    const resolved = resolveEntities([a, b]);

    expect(resolved.get(a.node)?.get("Activity")).toBe(resolved.get(b.node)?.get("Activity"));
    expect(resolved.get(a.node)?.get("Activity")?.name).toBe("Activity");
  });

  it("exits with an error when multiple colliding entities have exhausted their qualifiers", () => {
    const first = candidate(["memberships"], "Membership", "ExprA", "getMembershipA");
    const second = candidate(["membership"], "Membership", "ExprB", "getMembershipB");

    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const exit = vi.spyOn(process, "exit").mockImplementation((() => {
      throw new Error("exit");
    }) as never);

    try {
      expect(() => resolveEntities([first, second])).toThrow("exit");
      expect(error).toHaveBeenCalledWith(expect.stringContaining("Cannot disambiguate entity type Membership"));
    } finally {
      error.mockRestore();
      exit.mockRestore();
    }
  });
});
