import type { UnpluginInstance } from 'unplugin'
import unplugin from '.'
import type { Options } from './options'

// explicit type: otherwise the published types can import the undeclared `rollup`
const plugin: UnpluginInstance<Options | undefined>['rollup'] = unplugin.rollup

export default plugin
