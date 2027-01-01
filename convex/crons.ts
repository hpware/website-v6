import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

// Does nothing unless TECHNITIUM_SERVERS is set in the Convex env.
crons.interval("pull nameserver stats", { minutes: 5 }, internal.nameservers.pull, {});

export default crons;
