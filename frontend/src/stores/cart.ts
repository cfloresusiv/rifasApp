import { create } from "zustand";
import { persist } from "zustand/middleware";

export type CartTicket = {
  id: number;
  studentId: number;
  bookletId: number;
  number: number;
};

type CartState = {
  raffleSlug: string | null;
  tickets: CartTicket[];
  setRaffle: (slug: string) => void;
  toggleTicket: (t: CartTicket) => void;
  clear: () => void;
};

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      raffleSlug: null,
      tickets: [],
      setRaffle: (slug) => {
        if (get().raffleSlug === slug) return;
        set({ raffleSlug: slug, tickets: [] });
      },
      toggleTicket: (t) => {
        const exists = get().tickets.some((x) => x.id === t.id);
        set({ tickets: exists ? get().tickets.filter((x) => x.id !== t.id) : [...get().tickets, t] });
      },
      clear: () => set({ raffleSlug: null, tickets: [] }),
    }),
    { name: "rifas-cart" },
  ),
);
