/**
 * Augment this interface to customize the types that the router uses globally, like `useRouter()`, `<RouterLink>`, etc.
 *
 * - `Router` - swaps the public {@link Router} type (e.g. to `EXPERIMENTAL_Router`)
 * - `RouterLink` - type of the global `<RouterLink>` component in templates
 * - `RouterView` - type of the global `<RouterView>` component in templates
 *
 * **ONLY FOR INTERNAL USAGE**:
 *
 * - `$router` - the router instance
 * - `$route` - the current route location
 * - `beforeRouteEnter` - Page component option
 * - `beforeRouteUpdate` - Page component option
 * - `beforeRouteLeave` - Page component option
 */
export interface TypesConfig {}
