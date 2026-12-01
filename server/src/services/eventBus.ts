import type { Response } from 'express';

export type FamilyEventType =
  | 'kits_changed'
  | 'medicines_changed'
  | 'family_changed'
  | 'shopping_changed';

class FamilyEventBus {
  private readonly clients = new Map<string, Set<Response>>();

  subscribe(familyId: string, res: Response): () => void {
    let familyClients = this.clients.get(familyId);
    if (!familyClients) {
      familyClients = new Set();
      this.clients.set(familyId, familyClients);
    }
    familyClients.add(res);

    return () => {
      const current = this.clients.get(familyId);
      if (!current) return;
      current.delete(res);
      if (current.size === 0) {
        this.clients.delete(familyId);
      }
    };
  }

  emit(familyId: string, type: FamilyEventType): void {
    const familyClients = this.clients.get(familyId);
    if (!familyClients || familyClients.size === 0) return;

    const payload = `event: family_update\ndata: ${JSON.stringify({
      type,
      timestamp: Date.now(),
    })}\n\n`;

    for (const res of familyClients) {
      res.write(payload);
    }
  }

  subscriberCount(familyId: string): number {
    return this.clients.get(familyId)?.size ?? 0;
  }
}

export const familyEventBus = new FamilyEventBus();
