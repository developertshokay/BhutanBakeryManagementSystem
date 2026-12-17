import "server-only";
/**
 * The "system" connection runs as the table owner and is NOT restricted by
 * Row-Level Security. It is used only for things that are not bakery data
 * or that must happen before a bakery is known:
 *   - authentication & sessions
 *   - bakery signup and resolving a bakery from its public slug
 *   - the Super Admin panel
 *
 * ESLint blocks importing this file outside `src/server/auth`, `src/server/platform`
 * and `src/server/admin`.
 */
export { getSystemDb as systemDb } from "./pools";
