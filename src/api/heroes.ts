import { apiClient } from "./client";

// Our Heroes — admin-curated directory (backend: routes/ourHeroesRouter.js).
// The app only ever receives ACTIVE heroes; the server enforces that.
export type Hero = {
  _id: string;
  imageUrl: string;
  name: string;
  address: string;
  contact?: string;
  shortDescription: string;
  fullDescription: string;
  specialties: string[];
  activities: string[];
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
};

export type HeroPage = {
  success: boolean;
  heroes: Hero[];
  pagination: { page: number; limit: number; total: number; totalPages: number; hasMore: boolean };
};

export const heroesApi = {
  list: (params: { search?: string; page?: number; limit?: number }) =>
    apiClient.get<HeroPage>("/our-heroes", { params: { isActive: true, ...params } }),
  get: (id: string) => apiClient.get<{ success: boolean; hero: Hero }>(`/our-heroes/${encodeURIComponent(id)}`),
};
