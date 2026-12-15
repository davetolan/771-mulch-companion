import * as migration_20261108_165839_initial from './20261108_165839_initial';
import * as migration_20261212_140259_make_fundraising_url_optional from './20261212_140259_make_fundraising_url_optional';
import * as migration_20261212_142235_upgrade_3_96_auth_fields from './20261212_142235_upgrade_3_96_auth_fields';
import * as migration_20261212_213707_add_delivery_route_planner from './20261212_213707_add_delivery_route_planner';
import * as migration_20261212_222936_add_stop_order_and_map_preference from './20261212_222936_add_stop_order_and_map_preference';
import * as migration_20261215_012750_add_exclude_archive_and_base_location from './20261215_012750_add_exclude_archive_and_base_location';

export const migrations = [
  {
    up: migration_20261108_165839_initial.up,
    down: migration_20261108_165839_initial.down,
    name: '20261108_165839_initial',
  },
  {
    up: migration_20261212_140259_make_fundraising_url_optional.up,
    down: migration_20261212_140259_make_fundraising_url_optional.down,
    name: '20261212_140259_make_fundraising_url_optional',
  },
  {
    up: migration_20261212_142235_upgrade_3_96_auth_fields.up,
    down: migration_20261212_142235_upgrade_3_96_auth_fields.down,
    name: '20261212_142235_upgrade_3_96_auth_fields',
  },
  {
    up: migration_20261212_213707_add_delivery_route_planner.up,
    down: migration_20261212_213707_add_delivery_route_planner.down,
    name: '20261212_213707_add_delivery_route_planner',
  },
  {
    up: migration_20261212_222936_add_stop_order_and_map_preference.up,
    down: migration_20261212_222936_add_stop_order_and_map_preference.down,
    name: '20261212_222936_add_stop_order_and_map_preference',
  },
  {
    up: migration_20261215_012750_add_exclude_archive_and_base_location.up,
    down: migration_20261215_012750_add_exclude_archive_and_base_location.down,
    name: '20261215_012750_add_exclude_archive_and_base_location'
  },
];
