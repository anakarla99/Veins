import OwnerHome from "../components/OwnerHome";
import ProfileForm from "../components/ProfileForm";
import { currentProfile } from "../lib/current-profile";

export default async function Home() {
  const profile = await currentProfile();
  if (profile.unavailable || !profile.area) return <ProfileForm profile={profile} onboarding />;
  return <OwnerHome name={profile.name} />;
}
