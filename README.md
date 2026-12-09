# IITC Plugin: Grouped Comm

## Functionality
* Groups messages of the same player that belong to one action:
  * messages at most 2 seconds apart (e.g. destroying resonators, the links and fields that go down with them, and the "Your Portal is under attack" alerts), and
  * messages about a portal that is already in the group, up to 5 minutes apart (e.g. capturing a portal, deploying on it and linking from it).
* Messages with the same timestamp are ordered by type ("link created" comes before "field created", etc.)
* Groups are collapsed to their first message. Click the `+N` after it to show the rest, and `−` to hide them again.

## Limitations
* Groups only form from messages that follow each other in the comm. A message of another player in between starts a new group.
