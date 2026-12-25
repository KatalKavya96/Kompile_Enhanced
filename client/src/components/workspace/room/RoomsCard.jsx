import React from "react";
import { Link } from "react-router-dom";

function RoomsCard({ room }) {
  return (
    <Link
      to={`/workspace/room/${room._id}`}
      className="panel flex items-center justify-between gap-4 transition-colors hover:border-brand/60"
    >
      <h2 className="text-foreground font-semibold text-lg truncate">{room.name}</h2>

      <span className="shrink-0 text-sm text-muted-foreground">
        {room.memberCount}/{room.maxMembers}
      </span>
    </Link>
  );
}

export default RoomsCard;
