import { apiClient } from "./client";
import { UserRole } from "../context/RoleContext";

export type Announcement = {
  _id: string;
  title: string;
  description: string;
  imageUrl?: string;
  icon?: string;
  gradientFrom?: string;
  gradientTo?: string;
  actionType: "navigate" | "link" | "none";
  actionTarget?: string;
  actionText?: string;
  audience: "all" | "donor" | "seeker";
  priority: number;
  displayFrequency: "once_per_session" | "once_per_day" | "always";
  dismissible: boolean;
  // Changes whenever staff edit or re-publish the popup; used to show it again to people who closed an older version.
  version?: number;
};

// Maps to routes/announcementsPublicRouter.js -> GET /announcements/active
// (GET /announcements also still works — same handler). Passing the app's
// current RoleContext role lets the backend also return donor-only /
// seeker-only promos alongside the "all"-audience ones; a guest or a user
// who hasn't picked a role yet just gets the "all" set.
export const announcementsApi = {
  getActive: (role: UserRole) =>
    apiClient.get<{ success: boolean; announcements: Announcement[] }>(
      "/announcements/active",
      {
        params: role ? { audience: role } : undefined,
      },
    ),
};
