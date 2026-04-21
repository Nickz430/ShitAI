"use client";

import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import timeGridPlugin from "@fullcalendar/timegrid";
import interactionPlugin from "@fullcalendar/interaction";
import type { EventClickArg, EventDropArg } from "@fullcalendar/core";

interface FullCalendarWrapperProps {
  events: {
    id: string;
    title: string;
    start: string;
    end: string;
    backgroundColor?: string;
    borderColor?: string;
    extendedProps?: Record<string, unknown>;
  }[];
  onEventClick?: (info: EventClickArg) => void;
  onEventDrop?: (info: EventDropArg) => void;
  initialDate?: string;
}

export default function FullCalendarWrapper({ events, onEventClick, onEventDrop, initialDate }: FullCalendarWrapperProps) {
  return (
    <FullCalendar
      plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin]}
      initialView="dayGridMonth"
      initialDate={initialDate}
      headerToolbar={{
        left: "prev,next today",
        center: "title",
        right: "dayGridMonth,timeGridWeek,timeGridDay",
      }}
      events={events}
      eventClick={onEventClick}
      editable={!!onEventDrop}
      eventDrop={onEventDrop}
      height="100%"
      eventDisplay="block"
      dayMaxEvents={4}
      moreLinkText={(n) => `+${n} more`}
      eventContent={(arg) => {
        return (
          <div className="fc-event-main-frame px-1 py-0.5 truncate text-[11px] font-medium leading-tight">
            {arg.event.title}
          </div>
        );
      }}
      nowIndicator
      weekNumbers={false}
    />
  );
}
