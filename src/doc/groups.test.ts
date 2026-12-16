import { describe, expect, it } from "vitest";

import { groupsForCopies, tidyGroups } from "./groups";
import { newDoc, newShape } from "./makers";

const docOf = (groupIds: (string | null)[], groups: string[]) =>
	newDoc({
		shapes: groupIds.map((groupId, index) => newShape({ name: `s${index}`, groupId })),
		groups: groups.map((id) => ({ id, name: id })),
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
