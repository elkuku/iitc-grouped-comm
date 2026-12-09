# IITC Plugin: Grouped Comm

## Functionality
* Groups messages visually that were created at the same timestamp for the same player, assuming that all those messages represent one single action.
* Inside a group, orders messages by type ("link created" comes before "field created", etc.)

## Limitations
* "Kiling a portal" and "destroying links/fields" are separate groups, since Ingress processes them with different timestamps.
