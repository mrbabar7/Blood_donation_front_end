import React from "react";
import GuestLayout from "../../../src/components/GuestLayout";
import { DirectoryListScreen } from "../../directory/[type]";

// Guest listing/search/details for one directory category. Same list UI as the
// signed-in screen, rendered inside GuestLayout (no authenticated chrome) —
// DirectoryListScreen detects the guest layout and swaps owner/contact actions
// for the "Please log in to continue" prompt.
export default function GuestDirectoryList() {
  return (
    <GuestLayout>
      <DirectoryListScreen />
    </GuestLayout>
  );
}
