import { leadService } from '../src/services/leadService.js';
import { businessNameBlocklistService } from '../src/services/businessNameBlocklistService.js';
import { setBusinessNameChecker } from '../src/utils/contactName.js';

setBusinessNameChecker((name) => businessNameBlocklistService.isBusinessOwnedName(name));
await businessNameBlocklistService.refresh();

const result = await leadService.repairContactNames();
console.log(JSON.stringify(result, null, 2));
