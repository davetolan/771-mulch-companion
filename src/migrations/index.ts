import * as migration_20261108_165839_initial from './20261108_165839_initial';
import * as migration_20261212_140259_make_fundraising_url_optional from './20261212_140259_make_fundraising_url_optional';
import * as migration_20261212_142235_upgrade_3_96_auth_fields from './20261212_142235_upgrade_3_96_auth_fields';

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
    name: '20261212_142235_upgrade_3_96_auth_fields'
  },
];
