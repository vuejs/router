import type { UnpluginInstance } from 'unplugin'
import unplugin from '.'
import type { Options } from './options'

// explicit type: otherwise the published types can import the undeclared `rolldown`
const plugin: UnpluginInstance<Options | undefined>['rolldown'] =
  unplugin.rolldown

export default plugin
