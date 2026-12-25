import type { PlaceId } from '../../game/places';
import { Blades } from './blades';
import { Bones } from './bones';
import { Garden } from './garden';
import { Hall } from './hall';
import { Hearth } from './hearth';
import type { PlaceView } from './kit';
import { Roots } from './roots';
import { Rotunda } from './rotunda';
import { Stair } from './stair';

/** How each place looks. */
export const PLACE_VIEWS: Record<PlaceId, new () => PlaceView> = { duel: Blades, training: Garden, golem: Hall, dragon: Bones, titan: Hearth, roc: Stair, tree: Roots, kraken: Rotunda };
