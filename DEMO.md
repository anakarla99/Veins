# Demo Day script

Use the deployed URL as DEPLOYED_URL. Keep Device A as Pere, Device B as Marta, and have Supabase Table Editor open on the notifications table.

## 3-minute path

1. **Create the request — Device A, Pere (DEPLOYED_URL/owner)**
   - Open the owner route.
   - Click **Ask a neighbour**.
   - Choose a future date and start/end times.
   - Select Bruno, or select the dogs you want to show. If a selected dog has no care details, fill in its inline care field; an unselected dog does not block the request.
   - Click **Choose a neighbour**, then choose **Marta**.
   - Show the sent request with **Sent · waiting for reply**.
   - **If this breaks:** use the empty-state **Change dates** action if nobody is available; otherwise check that the deployed Supabase variables, RLS/grants migrations, and the care-details migration are applied.

2. **Accept it — Device B, Marta (DEPLOYED_URL/neighbour)**
   - Open the neighbour route.
   - Open Pere’s incoming request and show the dog names and care details.
   - Click **Accept**.
   - Return to Device A and refresh or wait for the refresh cycle. The request should show **Confirmed**.
   - **If this breaks:** confirm Device B is on /neighbour, the request is still pending, and the status route is reachable.

3. **Send a check-in — Device B**
   - In the accepted request, enter a short update such as “Bruno has had his walk and is relaxing.”
   - Click **Send update**.
   - On Device A, refresh or wait for the check-in to appear under **Check-ins**.
   - **If this breaks:** check that the request was accepted first and that the message is under 240 characters.

4. **Show notification evidence — Supabase**
   - Open Table Editor → notifications.
   - Filter by the request if needed.
   - Show the request_created row for Marta and the request_accepted row for Pere. The recipient, sent_at, and status columns show the recorded email attempt.
   - **If this breaks:** a failed row still proves the trigger was recorded; check RESEND_API_KEY, the sender/domain setup, and the recipient address.
