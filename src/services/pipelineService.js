import { leadRepository } from '../repositories/leadRepository.js';
import { pipelineStageService } from './pipelineStageService.js';
import { normalizePhone } from '../utils/phoneNormalizer.js';

const phoneKey = (phone) => {
  try {
    return normalizePhone(phone);
  } catch {
    return String(phone ?? '').trim();
  }
};

const dedupeLeadsByPhone = (leads) => {
  const byPhone = new Map();

  for (const lead of leads) {
    const key = phoneKey(lead.phone);

    if (!key) {
      continue;
    }

    const existing = byPhone.get(key);

    if (!existing) {
      byPhone.set(key, lead);
      continue;
    }

    const existingTime = existing.lastMessageAt ? new Date(existing.lastMessageAt).getTime() : 0;
    const leadTime = lead.lastMessageAt ? new Date(lead.lastMessageAt).getTime() : 0;
    const mergedUnread = (existing._count?.messages ?? 0) + (lead._count?.messages ?? 0);

    if (leadTime >= existingTime) {
      byPhone.set(key, {
        ...lead,
        name: lead.name || existing.name,
        _count: { messages: mergedUnread },
      });
    } else {
      byPhone.set(key, {
        ...existing,
        name: existing.name || lead.name,
        _count: { messages: mergedUnread },
      });
    }
  }

  return [...byPhone.values()];
};

export const pipelineService = {
  async getBoard() {
    await pipelineStageService.ensureDefaults();

    const [stages, rawLeads] = await Promise.all([
      pipelineStageService.list({ activeOnly: true }),
      leadRepository.findPipeline(),
    ]);

    const leads = dedupeLeadsByPhone(rawLeads);
    const stageKeys = new Set(stages.map((stage) => stage.key));
    const orphanLeads = [];
    const placedLeadIds = new Set();

    const columns = stages.map((stage) => ({
      id: stage.id,
      key: stage.key,
      name: stage.name,
      color: stage.color,
      isWon: stage.isWon,
      isLost: stage.isLost,
      leads: [],
    }));

    const columnMap = Object.fromEntries(columns.map((column) => [column.key, column]));

    for (const lead of leads) {
      if (placedLeadIds.has(lead.id)) {
        continue;
      }

      const entry = {
        ...lead,
        unreadCount: lead._count?.messages ?? 0,
      };

      if (columnMap[lead.status]) {
        columnMap[lead.status].leads.push(entry);
        placedLeadIds.add(lead.id);
      } else {
        orphanLeads.push(entry);
      }
    }

    if (orphanLeads.length && columns[0]) {
      for (const lead of orphanLeads) {
        if (!placedLeadIds.has(lead.id)) {
          columns[0].leads.push(lead);
          placedLeadIds.add(lead.id);
        }
      }
    }

    return {
      stages,
      columns,
      orphanCount: orphanLeads.length,
      unknownStatuses: [...new Set(orphanLeads.map((lead) => lead.status))].filter(
        (status) => !stageKeys.has(status),
      ),
    };
  },
};
