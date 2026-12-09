// ==UserScript==
// @id iitc-grouped-comm
// @name IITC Plugin: Grouped Comm
// @category Misc
// @version 0.1.0
// @namespace https://tempuri.org/iitc/grouped-comm
// @description Grouped Comm Plugin for IIC
// @match https://intel.ingress.com/*
// @grant none
// ==/UserScript==

// Wrapper function that will be stringified and injected
// into the document. Because of this, normal closure rules
// do not apply here.
function wrapper(plugin_info) {
    // Make sure that window.plugin exists. IITC defines it as a no-op function,
    // and other plugins assume the same.
    if(typeof window.plugin !== 'function') window.plugin = function() {};

    // ID/name of the plugin
    plugin_info.pluginId = 'grouped-comm';

    // ESLint directives for identifiers that are provided externally by the main
    // IITC script or third-party libraries. This prevents editor warnings like
    // "no-undef" and "no-unused-vars" in this file.
    /* global IITC:readonly, L:readonly, $ */
    /* exported setup, changelog */

    var changelog = [];

    // The entry point for this plugin.
    function setup() {

        // Messages of one player that are at most this far apart form one group.
        const TIME_WINDOW_MS = 2000;
        // Messages of one player about a portal already in the group join it up to this far apart.
        const PORTAL_WINDOW_MS = 5 * 60 * 1000;

        // Groups the user expanded, keyed by the GUID of the group's first message.
        const expandedGroups = new Set();

        function getMarkupOrder(data) {
            for (const ent of data.markup) {
                switch (ent[1].plain) {
                    case ' captured ':
                        return 0;
                    case ' deployed a Resonator on ':
                        return 1;
                    case ' linked from ':
                        return 2;
                    case ' created a Control Field @':
                        return 3;
                    case 'Your Portal ':
                        return 4;
                    case 'Your Link ':
                        return 5;
                    case ' Link ':
                        return 6;
                    case ' Control Field @':
                        return 7;
                }
            }
            return 8;
        }

        // Computed on demand, so messages parsed before this plugin started work as well.
        function getOrder(parsed) {
            if (parsed.groupOrder === undefined) {
                parsed.groupOrder = getMarkupOrder(parsed);
            }
            return parsed.groupOrder;
        }

        function getPortalKey(parsed) {
            const ent = parsed.markup.find((e) => e[0] === 'PORTAL');
            return ent ? `${ent[1].latE6},${ent[1].lngE6}` : null;
        }

        function belongsToGroup(group, parsed) {
            const last = group.last;
            if (!parsed.player.name || parsed.player.name !== last.player.name) {
                return false;
            }
            const gap = parsed.time - last.time;
            if (gap <= TIME_WINDOW_MS) {
                return true;
            }
            const portal = getPortalKey(parsed);
            return gap <= PORTAL_WINDOW_MS && portal !== null && group.portals.has(portal);
        }

        function buildGroups(data, guids) {
            const groups = [];
            let group = null;
            for (const guid of guids) {
                const parsed = data[guid][4];
                if (group && belongsToGroup(group, parsed)) {
                    group.guids.push(guid);
                } else {
                    group = { guids: [guid], portals: new Set() };
                    groups.push(group);
                }
                group.last = parsed;
                const portal = getPortalKey(parsed);
                if (portal !== null) {
                    group.portals.add(portal);
                }
            }
            return groups;
        }

        function toggleLabel(count, expanded) {
            return expanded ? '−' : `+${count}`;
        }

        function withRow(msg, html) {
            return [msg[0], msg[1], html, msg[3], msg[4]];
        }

        function markRow(html, groupId, classNames) {
            return html
                .replace('<tr ', `<tr data-comm-group="${groupId}" `)
                .replace('class="', `class="${classNames} `);
        }

        IITC.comm.renderData = (function (renderDataOriginal) {
            return function (data, element, likelyWereOldMsgs, sortedGuids) {
                if (!sortedGuids) {
                    return renderDataOriginal(data, element, likelyWereOldMsgs, sortedGuids);
                }

                // IITC draws nothing into a hidden channel, so skip the sorting and grouping too.
                // checkVisibility() is the standard counterpart of IITC's private _isVisible().
                const elm = document.getElementById(element);
                if (!elm || (elm.checkVisibility && !elm.checkVisibility())) {
                    return;
                }

                // toSorted() is stable: only messages with the same timestamp change places.
                const guids = sortedGuids
                    .filter((guid) => !IITC.comm.declarativeMessageFilter.filterMessage(data[guid][4]))
                    .toSorted((a, b) => {
                        const pa = data[a][4];
                        const pb = data[b][4];
                        return pa.time - pb.time
                            || pa.player.name.localeCompare(pb.player.name)
                            || getOrder(pa) - getOrder(pb);
                    });

                // Hand IITC a view of the data with the grouping classes added. The stored
                // row HTML stays untouched, since groups change when new messages arrive.
                const view = {};
                for (const group of buildGroups(data, guids)) {
                    const [head, ...rest] = group.guids;
                    if (rest.length === 0) {
                        view[head] = data[head];
                        continue;
                    }

                    const expanded = expandedGroups.has(head);
                    const toggle = `<span class="comm-group-toggle" data-count="${rest.length}">${toggleLabel(rest.length, expanded)}</span>`;
                    view[head] = withRow(data[head], markRow(data[head][2], head, 'comm-group-head')
                        .replace(/<\/td><\/tr>$/, `${toggle}</td></tr>`));

                    let prevTime = window.unixTimeToHHmm(data[head][0]);
                    for (const guid of rest) {
                        const time = window.unixTimeToHHmm(data[guid][0]);
                        let classNames = 'comm-extra-row';
                        if (time === prevTime) classNames += ' comm-same-time';
                        if (!expanded) classNames += ' comm-collapsed';
                        view[guid] = withRow(data[guid], markRow(data[guid][2], head, classNames));
                        prevTime = time;
                    }
                }

                return renderDataOriginal(view, element, likelyWereOldMsgs, guids);
            };
        })(IITC.comm.renderData);

        $(document).on('click', '#chat .comm-group-toggle', function (event) {
            event.preventDefault();
            event.stopPropagation();
            const row = this.closest('tr');
            const groupId = row.dataset.commGroup;
            const expand = !expandedGroups.has(groupId);
            if (expand) {
                expandedGroups.add(groupId);
            } else {
                expandedGroups.delete(groupId);
            }
            for (const extra of row.parentNode.querySelectorAll('tr.comm-extra-row')) {
                if (extra.dataset.commGroup === groupId) {
                    extra.classList.toggle('comm-collapsed', !expand);
                }
            }
            this.textContent = toggleLabel(this.dataset.count, expand);
        });

        $('<style>').prop('type', 'text/css').text(`
#chat tr.comm-extra-row.comm-collapsed {
    display: none;
}

#chat tr.comm-extra-row > td:nth-child(2),
#chat tr.comm-extra-row.comm-same-time > td:nth-child(1) {
    visibility: hidden;
}

#chat tr:has(+ tr.comm-extra-row:not(.comm-collapsed)) > td {
    padding-bottom: 0;
}

#chat .comm-group-toggle {
    margin-left: 0.5em;
    padding: 0 0.4em;
    border-radius: 3px;
    background: rgba(255, 255, 255, 0.15);
    cursor: pointer;
    white-space: nowrap;
    font-size: smaller;
}
`).appendTo('head');


    }

    // Add an info property for IITC's plugin system
    setup.info = plugin_info;

    // Add the changelog property to the info object for IITC's plugin system
    if (typeof changelog !== 'undefined') setup.info.changelog = changelog;

    // Make sure window.bootPlugins exists and is an array
    if (!window.bootPlugins) window.bootPlugins = [];
    // Add our startup hook
    window.bootPlugins.push(setup);
    // If IITC has already booted, immediately run the 'setup' function
    if (window.iitcLoaded && typeof setup === 'function') setup();
}

// Create a script element to hold our content script
var script = document.createElement('script');
var info = {};

// GM_info is defined by the assorted monkey-themed browser extensions
// and holds information parsed from the script header.
if (typeof GM_info !== 'undefined' && GM_info && GM_info.script) {
    info.script = {
        version: GM_info.script.version,
        name: GM_info.script.name,
        description: GM_info.script.description
    };
}

// Create a text node and our IIFE inside of it
var textContent = document.createTextNode('('+ wrapper +')('+ JSON.stringify(info) +')');
// Add some content to the script element
script.appendChild(textContent);
// Finally, inject it... wherever.
(document.body || document.head || document.documentElement).appendChild(script);
