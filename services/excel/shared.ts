import { Tenant } from '../../types';
import { getTenantById } from '../tenantService';
import { getActiveTenantScope } from '../databaseService';
import { naturalSortBlockAndNumber } from '../../src/utils/driveAndSortUtils';

export { naturalSortBlockAndNumber };

export const getExcelTenantMeta = (tenant?: Tenant) => {
  const t = tenant || getTenantById(getActiveTenantScope());
  const rtNum = t?.rt || '02';
  const rtLabel = `RT_${rtNum}`;
  const rtDisplayName = `RT ${rtNum}`;
  const fullTitle = t?.name || `${rtDisplayName} / RW ${t?.rw || '020'}`;
  return { t, rtNum, rtLabel, rtDisplayName, fullTitle };
};

