/** Adds a value to the list a map keeps under a key, starting the list if there's none. */
export const addTo = <K, V>(map: Map<K, V[]>, key: K, value: V) => {
	const list = map.get(key);
	if (list) {
		list.push(value);
	} else {
		map.set(key, [value]);
	}
};
