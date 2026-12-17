export default function Avatar({ name, photo }: { name: string; photo: string | null }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase();
  return photo
    ? <img className="avatar" width="56" height="56" src={photo} alt="" />
    : <span className="avatar" aria-hidden="true">{initials || "?"}</span>;
}
