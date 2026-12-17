import { describe, expect, it } from "vitest";

import { groupsForCopies, isMask, masksOf, membersOf, tidyGroups, topGroupIdOf } from "./groups";
import { newDoc, newShape } from "./makers";

const docOf = (groupIds: (string | null)[], groups: string[]) =>
	newDoc({
		shapes: groupIds.map((groupId, index) => newShape({ name: `s${index}`, groupId })),
		groups: groups.map((id) => ({ id, name: id, parentId: null, isClipped: false })),
	});

const order = (doc: ReturnType<typeof docOf>) => doc.shapes.map((shape) => shape.name).join(" ");

describe("tidyGroups", () => {
	it("brings a group's shapes together where its lowest one is", () => {
		const doc = docOf(["a", null, "a", "b", null, "b", "a"], ["a", "b"]);
		tidyGroups(doc);
		expect(order(doc)).toBe("s0 s2 s6 s1 s3 s5 s4");
	});

	it("leaves a document that's already right as it is", () => {
		const doc = docOf([null, "a", "a", null], ["a"]);
		const shapes = doc.shapes;
		tidyGroups(doc);
		expect(doc.shapes).toBe(shapes);
	});

	it("drops groups without shapes and group ids without a group", () => {
		const doc = docOf(["gone", "a"], ["a", "empty"]);
		tidyGroups(doc);
		expect(doc.shapes[0].groupId).toBe(null);
		expect(doc.groups.map((group) => group.id)).toEqual(["a"]);
	});
});

describe("groupsForCopies", () => {
	it("makes a new group for copies of a whole group, and joins copies of a part", () => {
		const doc = docOf(["a", "a", "b", "b"], ["a", "b"]);
		const originals = [doc.shapes[0], doc.shapes[1], doc.shapes[2]];
		const copies = originals.map((shape) => newShape({ groupId: shape.groupId }));
		const made = groupsForCopies(doc, originals, copies);
		expect(made).toHaveLength(1);
		expect(made[0].name).toBe("a copy");
		expect(copies[0].groupId).toBe(made[0].id);
		expect(copies[1].groupId).toBe(made[0].id);
		expect(copies[2].groupId).toBe("b");
	});
});

describe("groups inside groups", () => {
	const nested = () => {
		// s0 and s3 are in "outer"; s1 and s4 in "inner", which is in "outer"; s2 is loose.
		const doc = docOf(["outer", "inner", null, "outer", "inner"], ["outer", "inner"]);
		doc.groups[1].parentId = "outer";
		return doc;
	};

	it("keeps everything in a group together, however deep", () => {
		const doc = nested();
		tidyGroups(doc);
		expect(order(doc)).toBe("s0 s1 s4 s3 s2");
		expect(membersOf(doc, "outer").map((shape) => shape.name)).toEqual(["s0", "s1", "s4", "s3"]);
		expect(topGroupIdOf(doc, doc.shapes[1])).toBe("outer");
	});

	it("puts a group whose parent is gone, or that is in itself, at the top", () => {
		const doc = docOf(["a", "b"], ["a", "b"]);
		doc.groups[0].parentId = "b";
		doc.groups[1].parentId = "a";
		tidyGroups(doc);
		expect(doc.groups.some((group) => group.parentId === null)).toBe(true);
		const lost = docOf(["a"], ["a"]);
		lost.groups[0].parentId = "nowhere";
		tidyGroups(lost);
		expect(lost.groups[0].parentId).toBe(null);
	});

	it("copies a whole group with the groups inside it", () => {
		const doc = nested();
		tidyGroups(doc);
		const originals = membersOf(doc, "outer");
		const copies = originals.map((shape) => newShape({ groupId: shape.groupId }));
		const made = groupsForCopies(doc, originals, copies);
		expect(made.map((group) => group.name).sort()).toEqual(["inner", "outer copy"]);
		const outer = made.find((group) => group.name === "outer copy");
		const inner = made.find((group) => group.name === "inner");
		expect(inner?.parentId).toBe(outer?.id);
		expect(copies[1].groupId).toBe(inner?.id);
		expect(copies[0].groupId).toBe(outer?.id);
	});

	it("masks what's above the bottom shape of a clipped group, not the mask itself", () => {
		const doc = nested();
		tidyGroups(doc);
		doc.groups[0].isClipped = true;
		const [mask, inInner] = doc.shapes;
		expect(masksOf(doc, mask)).toEqual([]);
		expect(masksOf(doc, inInner)).toEqual([mask]);
		expect(masksOf(doc, doc.shapes[4])).toEqual([]);
		expect(isMask(doc, mask)).toBe(true);
		mask.isHidden = true;
		expect(masksOf(doc, inInner)).toEqual([]);
	});
});
