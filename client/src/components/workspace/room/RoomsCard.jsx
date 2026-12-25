import React from "react";
import { Link } from "react-router-dom";

function RoomsCard({ room }) {
  return (
    <Link
      to={`/workspace/room/${room._id}`}
      className="relative block p-4 rounded-xl bg-card border border-border hover:border-input transition-all cursor-pointer min-h-[80px]"
    >
      <h2 className="text-foreground font-semibold text-lg truncate">{room.name}</h2>

      <span className="absolute bottom-3 right-4 text-muted-foreground text-sm">
        {room.memberCount}/{room.maxMembers}
      </span>
    </Link>
  );
}

export default RoomsCard;
