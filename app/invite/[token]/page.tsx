"use client";

import { use, useEffect, useState } from "react";
import { supabase } from "../../../lib/supabase";

export default function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const [message, setMessage] = useState("Connecting you with your neighbour…");

  useEffect(() => {
    async function redeem() {
      const { error } = await supabase.rpc("redeem_connection_invite", { token });
      if (error) { setMessage(error.message); return; }
      setMessage("You are now connected. Taking you to your home…");
      window.setTimeout(() => window.location.assign("/owner"), 900);
    }
    void redeem();
  }, [token]);

  return <main className="shell"><div className="content"><p className="eyebrow">Veins invitation</p><h1>{message}</h1><p className="lede">You must sign in with Google before an invitation can be accepted.</p></div></main>;
}
