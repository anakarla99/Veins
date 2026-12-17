import ProfileForm from "../../components/ProfileForm";
import { currentProfile } from "../../lib/current-profile";

export default async function ProfilePage() {
  return <ProfileForm profile={await currentProfile()} />;
}
