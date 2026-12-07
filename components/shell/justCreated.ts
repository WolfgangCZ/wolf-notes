// Pages created in this session that should get title focus when opened.
const ids = new Set<string>();
export const markJustCreated = (id: string) => void ids.add(id);
export const consumeJustCreated = (id: string) => ids.delete(id);
