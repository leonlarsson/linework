import type { TDoc, TGroup, TShape } from "./schema";

/**
 * Groups: shapes that belong together in the layer list (a sign's board, tubes and halo),
 * folded, named, hidden, locked and moved as one. A shape names its group (`groupId`); the
 * document lists the groups. A group's shapes always lie together in the drawing order, and
 * groups don't hold other groups.
 */

/** The group a shape is in, if the document still has it. */
export const groupOf = (doc: Pick<TDoc, "groups">, shape: Pick<TShape, "groupId">) =>
	shape.groupId ? doc.groups.find((group) => group.id === shape.groupId) : undefined;

/** A group's shapes, bottom first. */
export const membersOf = (doc: Pick<TDoc, "shapes">, groupId: string) =>
	doc.shapes.filter((shape) => shape.groupId === groupId);

/** A name no group of the document has yet: "Group 3". */
export const nextGroupName = (doc: Pick<TDoc, "groups">) => {
	const taken = new Set(doc.groups.map((group) => group.name));
	let number = doc.groups.length + 1;
	while (taken.has(`Group ${number}`)) {
		number += 1;
	}
	return `Group ${number}`;
};

/**
 * Puts the groups right after anything changed the shapes, in place: a shape whose group is
 * gone is in none, a group with no shapes goes, and each group's shapes are brought together
 * where its lowest one is. Leaves a document that's already right untouched.
 */
export const tidyGroups = (doc: TDoc) => {
	if (doc.groups.length === 0) {
		for (const shape of doc.shapes) {
			if (shape.groupId !== null) {
				shape.groupId = null;
			}
		}
		return;
	}
	const known = new Set(doc.groups.map((group) => group.id));
	const members = new Map<string, TShape[]>();
	let isApart = false;
	let previous: string | null = null;
	for (const shape of doc.shapes) {
		if (shape.groupId !== null && !known.has(shape.groupId)) {
			shape.groupId = null;
		}
		const id = shape.groupId;
		if (id !== null) {
			const list = members.get(id);
			if (list) {
				// Seen before, and something else came in between.
				isApart ||= previous !== id;
				list.push(shape);
			} else {
				members.set(id, [shape]);
			}
		}
		previous = id;
	}
	if (members.size !== doc.groups.length) {
		doc.groups = doc.groups.filter((group) => members.has(group.id));
	}
	if (!isApart) {
		return;
	}
	const placed = new Set<string>();
	const order: TShape[] = [];
	for (const shape of doc.shapes) {
		if (shape.groupId === null) {
			order.push(shape);
		} else if (!placed.has(shape.groupId)) {
			placed.add(shape.groupId);
			order.push(...(members.get(shape.groupId) ?? []));
		}
	}
	doc.shapes = order;
};

/**
 * Gives copies of shapes their place among the groups: copies of a whole group become a
 * group of their own, named after it; copies of only some of a group's shapes join it.
 * Returns the groups to add to the document.
 */
export const groupsForCopies = (doc: TDoc, originals: TShape[], copies: TShape[]): TGroup[] => {
	const made: TGroup[] = [];
	const copied = new Map<string, number>();
	for (const shape of originals) {
		if (shape.groupId !== null) {
			copied.set(shape.groupId, (copied.get(shape.groupId) ?? 0) + 1);
		}
	}
	for (const [groupId, count] of copied) {
		const group = doc.groups.find((candidate) => candidate.id === groupId);
		const isWhole = group !== undefined && count === membersOf(doc, groupId).length;
		const copy = isWhole ? { id: `${groupId}-${copies[0]?.id}`, name: `${group.name} copy` } : null;
		if (copy) {
			made.push(copy);
		}
		for (const shape of copies) {
			if (shape.groupId === groupId) {
				shape.groupId = copy ? copy.id : group ? groupId : null;
			}
		}
	}
	return made;
};
