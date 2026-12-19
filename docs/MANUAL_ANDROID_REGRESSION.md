# Manual Android regression test (seeker + donor)

Use two phones (or one phone + one emulator), a release/preview build, and two TEST accounts: Seeker S and Donor D
(D must be available, not in the 90-day recovery). Use a third account D2 and a second seeker S2 for the multi-donor steps.
Tick each line only after you SAW it. Note device, build and API URL at the top of your results.

## A. Basics
1. Cold start the app (force-stop first). It opens without a blank screen; session restores for S.
2. Switch language to Urdu: Requests, Chats and Profile are RTL and fully translated. Switch back to English.

## B. Notify and track (the reported regression)
3. S: search D, tap Notify. Expect a success message.
4. S: open the Requests tab IMMEDIATELY (within 2 seconds). The request must be visible as Pending with its exact expiry date/time (no countdown).
5. S: pull to refresh, switch to another tab and back, kill the app and reopen. The request is still there each time.
6. D: the request shows under Waiting; a notification arrives; tap it: it opens the Requests tab on that exact request.
7. Turn on airplane mode on S, notify D2, turn it off. The request appears after reconnect or refresh (no duplicate card).

## C. Accept, message, lock, release
8. D: Accept. S: card becomes Accepted with Message, Lock, Release.
9. S: Message opens the chat for THAT request. Send text and a photo; D sees both with ticks.
10. S: Lock. D gets "Seeker has locked you for donation." and sees Locked by Seeker + Donation Started (no "I have donated blood").
11. S: Release. D gets the release message; S now sees Notify again for D.
12. Accept S's request with D and D2, Lock D only: D2 stays Accepted (not released).

## D. Donation, agreement, completion
13. S: Lock D again. D: Donation Started. S sees Yes, Agree and Message (no Mark Complete yet).
14. S: Yes, Agree. D now sees "I have donated blood". D presses it. S gets a notification; S sees Mark Complete.
15. S: Mark Complete. Request moves to History; D is in recovery; other Locked/On hold requests of D to other seekers are auto-released and S2 is notified.
16. Reminders: repeat 13-14 and do NOT complete; S gets a reminder every 6 hours (check at +6 h or use staging config); after Mark Complete reminders stop.

## E. One active donation
17. S and S2 both Lock D. D starts Donation for S: S2's request shows On Hold (Donation Started disabled) and S2 is notified.
18. S presses Not yet / D cancels: S2 returns to Locked by Seeker with the availability notification.

## F. Failure paths
19. D: "I can't donate at this time" with a message: no allegation; S sees it; with a Released donor from the last 12 h, "Re-notify Released Donors (N)" appears with the right N. Confirm: those donors get "Seeker needs your help again..." once; double-tap sends once.
20. S: Report a locked donor after a delay: D is restricted; allegation donors are NOT in the re-notify count.
21. S ignores an unconfirmed finished donation, then tries a new request: "You cannot send new requests until you complete your previous request."

## G. Expiry
22. Leave a Pending request for 12 hours (or lower the TTL in staging). It becomes Expired by itself even with both apps closed; D cannot accept it late; S can notify D again.

## H. Pagination
23. With more than 30 closed requests, History shows 30 and "Show more" loads older ones without duplicates; open requests and their buttons never disappear while paging.
24. Open a notification for an OLD request: the app opens the right tab; if the request is gone it shows the plain list (no crash).

## I. Network and lifecycle
25. Slow network (throttled): spinners always stop; pull-to-refresh recovers; no stale list overwrites a newer one.
26. Background the app 5 minutes, return: lists refresh; chat reconnects; no duplicate cards.
