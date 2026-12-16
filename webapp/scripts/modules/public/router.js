import Constants from '../constants.js';
import Util from '../util.js';
import {
    getFilters, setFilters, filterAndSortData, initAutocomplete,
    setSort, setNewSpeciesFilterState, setFilter, updateActiveFilterBadges
} from './filters.js';
import {
    renderPageName, renderSightings, renderExploreMenu, fillStats,
    renderMapMenu, renderMapPage, renderHome, renderLocationList, renderYearList, renderStories
} from './rendering.js';
import State from './state.js';
import { showLoader, hideLoader, resetLoader } from '../loader.js?v=20261216_0415';
import { setSiteLogo, stopYoutubeVideos, renderModeToggle, updateMobileNavActiveTab, updateMobileFilterToggleBadge, updateSortToggleLabel } from './ui-helpers.js';
import { computeInternalDataFields } from './data-helpers.js';

let isSamePageNavigation = false;

/**
 * Switch content mode (bird / insect / future modes).
 * Updates state, logo, toggle UI, URL, and reloads the current page with the new mode's data.
 */
export function setMode(mode) {
    if (!Constants.MODE[mode]) {
        console.warn('Unknown mode:', mode);
        return;
    }
    const opensFeedOnModeClick = !State.currentPage
        || State.currentPage === Constants.HOME
        || State.currentPage === Constants.STORIES
        || State.currentPage === Constants.ABOUT;
    if (State.currentMode === mode) {
        // Still refresh toggle active state in case of external nav
        renderModeToggle(mode);
        if (opensFeedOnModeClick) {
            showPage(Constants.ARCHIVE);
        }
        return;
    }
    State.updateCurrentMode(mode);
    setSiteLogo(Constants.MODE, mode);
    renderModeToggle(mode);

    // Invalidate mode-specific cached containers so explore and map menus re-render cleanly
    $('.explore-menu .list').removeAttr('data-mode').empty();
    $('.map-menu').removeAttr('data-mode').empty();
    $('.right-pane').removeAttr('data-mode').empty();

    let targetPage = State.currentPage;
    if (opensFeedOnModeClick) {
        targetPage = Constants.ARCHIVE;
    } else if (targetPage === Constants.EXPLORE_PAGE) {
        targetPage = Constants.EXPLORE_MENU;
    }

    // Rebuild current URL with new mode and navigate (reloads data for current page)
    const filter = getFilters();
    const state = {
        page: targetPage,
        params: {},
        filter: filter,
        sort: State.sort
    };
    // Preserve key params that affect the current view
    const urlParams = Util.getUrlParams();
    if (targetPage !== Constants.EXPLORE_MENU && urlParams.family) state.params.family = decodeURIComponent(urlParams.family);
    if (targetPage === Constants.STORIES && urlParams.story) state.params.story = decodeURIComponent(urlParams.story);
    if (urlParams.sighting) state.params.sighting = decodeURIComponent(urlParams.sighting);
    if (urlParams.place) state.params.place = decodeURIComponent(urlParams.place);
    if (urlParams.date) state.params.date = decodeURIComponent(urlParams.date);
    if (urlParams.camera_model) state.params.camera_model = decodeURIComponent(urlParams.camera_model);
    if (urlParams.trip_id) state.params.trip_id = decodeURIComponent(urlParams.trip_id);

    history.pushState(state, '', getUrlFromState(state));
    // Force a full reload of the page content under the new mode
    showPage(targetPage, state.params, true);
}

export function showStoriesPage() {
    $('.home .featured').removeClass('hidden').addClass('collapsed');
    $('.stories').addClass('expanded');
}

let aboutPageLoaded = false;

export function loadAboutPage() {
    const $about = $('.about-page');
    if (!aboutPageLoaded && $about.length && !$about.children().length && typeof fetch === 'function') {
        aboutPageLoaded = true;
        fetch('about.html?v=20261203_1732')
            .then(res => (res && res.ok ? res.text() : ''))
            .then(html => {
                if (html) $about.html(html);
                else aboutPageLoaded = false;
            })
            .catch(() => {
                aboutPageLoaded = false;
            });
    }
}

export function showAboutPage() {
    $('.home .featured').removeClass('hidden').addClass('collapsed');
    loadAboutPage();
}

export function clearExploreMenu() {
    $('.home .featured').removeClass('collapsed');
    $('.explore-menu').removeClass('expanded');
}

export function clearStoriesPage() {
    $('.stories').removeClass('expanded');
}

export function hideRightPane() {
    if ($('.right-pane').is(":visible")) {
        toggleRightPane();
    }
}

export function toggleRightPane() {

    if ($(".right-pane").is(":visible")) {
        $(".right-pane-button").removeClass('button-active');
        $(".right-pane").addClass("slide-out");
        setTimeout(function () {
            $(".right-pane").hide();
        }, 250);
        $('.overlay-on-body').addClass('fadeout');
        setTimeout(function () { $('.overlay-on-body').removeClass('fadeout').hide() }, 250);
        // document.body.style.overflow = 'visible';
    } else {
        const currentMode = State.currentMode;
        const renderedMode = $(".right-pane").attr('data-mode');
        if (renderedMode !== currentMode || $(".right-pane").html() == '') {
            $(".right-pane").empty().attr('data-mode', currentMode);
            $(".right-pane").append("<h1>Index by Location</h1>");
            renderLocationList($(".right-pane"));

            $(".right-pane").append("<h1>Index by Year</h1>");
            renderYearList($(".right-pane"));

            const filteredSpecies = [...new Set(State.data.filteredSightings.map(b => b.species?.key || 'unidentified'))];
            $(".right-pane").append("<h1>Species List<span class='count'>" + filteredSpecies.length + "<span></h1>");
            filteredSpecies.sort().forEach(function (species) {
                const spName = State.data.species?.[species]?.name || Util.capitalize(species.replace(/[-_]/g, ' '));
                $(".right-pane").append("<div class='species'><button class='family' onclick='triggerFilter(\"sighting\", \"" + spName + "\")'><span>" + spName + "</span></button></div>");
            });

            $(".right-pane").append("<h1></h1>");
        }
        $(".right-pane-button").addClass('button-active');
        $(".right-pane").removeClass("slide-out").show();
        $('.overlay-on-body').show();
    }
}

export function getUrlFromState(state) {
    if (state.page == Constants.HOME) {
        // Keep mode in the URL even on the home page so back/forward and sharing preserve it
        if (State.currentMode != Constants.MODE_BIRD) {
            return "?mode=" + encodeURIComponent(State.currentMode);
        }
        return (window.location.origin + window.location.pathname); // blank url for default
    }
    var url = "?page=" + encodeURIComponent(state.page);
    if (State.currentMode != Constants.MODE_BIRD) {
        url += "&mode=" + State.currentMode;
    }
    if ([Constants.EXPLORE_PAGE].includes(state.page) && state.params && state.params.family) url += "&family=" + encodeURIComponent(state.params.family);
    if ([Constants.ARCHIVE, Constants.MAP].includes(state.page) && state.filter && state.filter.sighting) url += "&sighting=" + encodeURIComponent(state.filter.sighting);
    if ([Constants.ARCHIVE, Constants.MAP].includes(state.page) && state.filter && state.filter.place) url += "&place=" + encodeURIComponent(state.filter.place);
    if ([Constants.ARCHIVE, Constants.MAP].includes(state.page) && state.filter && state.filter.date) url += "&date=" + encodeURIComponent(state.filter.date);
    if ([Constants.ARCHIVE, Constants.MAP].includes(state.page) && state.filter && state.filter.camera_model) url += "&camera_model=" + encodeURIComponent(state.filter.camera_model);
    if ([Constants.ARCHIVE, Constants.MAP].includes(state.page) && state.filter && state.filter.trip_id) url += "&trip_id=" + encodeURIComponent(state.filter.trip_id);
    if (!(state.sort.by == 'date' && state.sort.descending)) {
        if ([Constants.EXPLORE_PAGE, Constants.ARCHIVE, Constants.MAP].includes(state.page) && state.sort && state.sort.by) url += "&sort_by=" + encodeURIComponent(state.sort.by);
        if ([Constants.EXPLORE_PAGE, Constants.ARCHIVE, Constants.MAP].includes(state.page) && state.sort && state.sort.descending) url += "&sort_descending=" + encodeURIComponent(state.sort.descending);
    }
    if (State.newSpeciesFilter) url += "&newspecies=true";
    if (State.ratingFilter) url += "&rating=" + State.ratingFilter;
    if (state.params && state.params.story) url += "&story=" + encodeURIComponent(state.params.story);
    return url;
}

export function retrieveStateFromUrlParams() {
    var urlParams = Util.getUrlParams();
    const isMobile = State.IS_MOBILE_DEVICE;
    const defaultPage = isMobile ? Constants.ARCHIVE : Constants.HOME;
    let page = urlParams.page ? decodeURIComponent(urlParams.page) : defaultPage;
    if (page === 'f') page = Constants.ARCHIVE;
    if (isMobile && (page === Constants.HOME || !page)) page = Constants.ARCHIVE;
    State.updateCurrentPage(page);
    State.updateCurrentMode(Constants.normalizeMode(urlParams.mode ? decodeURIComponent(urlParams.mode) : Constants.MODE_BIRD));

    if ([Constants.EXPLORE_PAGE, Constants.ARCHIVE, Constants.MAP].includes(urlParams.page) && urlParams.sort_by) {
        let newSort = { by: decodeURIComponent(urlParams.sort_by), descending: !!urlParams.sort_descending };
        $(".sortby").ready(function () {
            $(".sortby button[data-value]").removeClass("button-active");
            $(".sortby button[data-value='" + newSort.by + "']").addClass("button-active");
            if (newSort.descending) {
                $(".sortby button[data-value='" + newSort.by + "'] span.order").addClass('desc').removeClass('asc');
            } else {
                $(".sortby button[data-value='" + newSort.by + "'] span.order").removeClass('desc').addClass('asc');
            }
            updateSortToggleLabel();
        });
        setSort(newSort);
    } else {
        setSort({ by: 'date', descending: true });
        $(".sortby").ready(function () {
            $(".sortby button[data-value='date'] span.order").addClass('desc').removeClass('asc');
            updateSortToggleLabel();
        });
    }

    if ([Constants.EXPLORE_PAGE, Constants.ARCHIVE, Constants.MAP].includes(urlParams.page) && urlParams.newspecies) {
        State.updateNewSpeciesFilter(urlParams.newspecies);
        $('.newspeciesfilter').ready(setNewSpeciesFilterState);
    }
    if ([Constants.EXPLORE_PAGE, Constants.ARCHIVE, Constants.MAP].includes(urlParams.page) && urlParams.rating) {
        State.updateRatingFilter(urlParams.rating || 0);
    }
    if ([Constants.ARCHIVE, Constants.MAP].includes(State.currentPage)) {
        State.updateTripIdFilter(urlParams.trip_id ? decodeURIComponent(urlParams.trip_id).trim() : null);
    } else {
        State.updateTripIdFilter(null);
    }

    if ([Constants.ARCHIVE, Constants.MAP].includes(State.currentPage)) {
        $(".filter").ready(function () {
            if (urlParams.sighting) $(".filter input[data-value='sighting']").addClass("button-active").val(Util.capitalize(decodeURIComponent(urlParams.sighting)).trim());
            if (urlParams.place) $(".filter input[data-value='place']").addClass("button-active").val(Util.capitalize(decodeURIComponent(urlParams.place)).trim());
            if (urlParams.date) {
                $(".filter input[data-value='date']").val(Util.capitalize(decodeURIComponent(urlParams.date)).trim());
                $(".filter input[data-value='date'] + button").removeClass("hidden").addClass("button-active").html(Util.capitalize(decodeURIComponent(urlParams.date)).trim());
            }
            if (urlParams.camera_model) {
                // Ensure it's correctly assigned to the input if it's there, or just keep it in state
                $(".filter input[data-value='camera_model']").addClass("button-active").val(decodeURIComponent(urlParams.camera_model).trim());
            }
        });
    }
}


export function updateStorySlug(slug) {
    const urlParams = Util.getUrlParams();
    if (urlParams.story === slug) return;

    const state = { ...(history.state || {}) };
    state.params = { ...(state.params || {}) };
    state.params.story = slug;

    const newUrl = getUrlFromState(state);
    history.replaceState(state, '', newUrl);
}

window.addEventListener('story-in-view', (e) => {
    if (State.currentPage === Constants.STORIES) {
        updateStorySlug(e.detail.slug);
    }
});


const UI_VIEWS = [
    '.home', '.home-page', '.home .menu', '.home .explore-menu', '.map-menu', '.about-page', '.stories',
    '.sightings-list', '.filter-panel', '.filter-panel .filter', '.filter-panel .sortby', '.filter-panel .stats'
];

const VIEW_STATES = {
    [Constants.ARCHIVE]: {
        show: ['.home', '.sightings-list', '.filter-panel', '.filter-panel .filter', '.filter-panel .sortby', '.filter-panel .stats'],
        featured: 'hidden'
    },
    [Constants.EXPLORE_MENU]: {
        show: ['.home', '.home .explore-menu'],
        featured: 'visible'
    },
    [Constants.EXPLORE_PAGE]: {
        show: ['.home', '.sightings-list', '.filter-panel', '.filter-panel .filter', '.filter-panel .sortby', '.filter-panel .stats'],
        featured: 'hidden'
    },
    [Constants.MAP_MENU]: {
        show: ['.home', '.map-menu'],
        featured: 'collapsed'
    },
    [Constants.MAP]: {
        show: ['.home', '.sightings-list', '.filter-panel', '.filter-panel .filter', '.filter-panel .sortby', '.filter-panel .stats'],
        featured: 'hidden'
    },
    [Constants.STORIES]: {
        show: ['.stories', '.home'],
        featured: 'collapsed'
    },
    [Constants.ABOUT]: {
        show: ['.home', '.about-page'],
        featured: 'collapsed'
    },
    'DEFAULT': {
        show: ['.home', '.home .menu', '.home-page'], // Always allow home-page, let CSS hide it on mobile if needed
        featured: 'visible'
    }
};

function updatePageUI(page) {
    const config = VIEW_STATES[page] || VIEW_STATES.DEFAULT;

    // Scoping attributes for CSS (mobile feed filter isolation and page-specific rules)
    $('body').attr('data-page', page);
    $('.filter-panel').attr('data-page', page);

    // Hide all managed views
    $(UI_VIEWS.join(', ')).hide();
    $(UI_VIEWS.join(', ')).removeClass('fadein');

    // Show specific views
    let toShow = config.show;
    if (typeof toShow === 'function') {
        toShow = toShow(State.IS_MOBILE_DEVICE);
    }
    // Use css('display', '') to allow CSS media queries (e.g. mobile.css) to control visibility
    // instead of show() which forces inline display: block
    $(toShow.join(', ')).css('display', '');

    if ((page === Constants.HOME || !page) && !isSamePageNavigation) {
        const elementsToAnimate = $('.home-page, .home .menu');
        elementsToAnimate.removeClass('fadein');
        void elementsToAnimate[0].offsetWidth; // trigger reflow
        elementsToAnimate.addClass('fadein');
    }

    if (page === Constants.EXPLORE_MENU) {
        const elementsToAnimate = $('.explore-menu');
        elementsToAnimate.removeClass('fadein');
        void elementsToAnimate[0].offsetWidth; // trigger reflow
        elementsToAnimate.addClass('fadein');
    }

    if (page === Constants.ABOUT) {
        loadAboutPage();
    }

    // Handle Featured Section
    const featured = $('.home .featured');
    featured.removeClass('hidden collapsed');
    if (config.featured === 'hidden') featured.addClass('hidden');
    else if (config.featured === 'collapsed') featured.addClass('collapsed');
}

export function showPage(page, params, isPopstate) {
    stopYoutubeVideos();
    resetLoader();

    const isMobile = State.IS_MOBILE_DEVICE;
    if ((page === Constants.HOME || page === 'f' || !page) && isMobile) {
        page = Constants.ARCHIVE;
    }

    var filter = getFilters();
    if (params) {
        filter.place = params.place || filter.place || '';
        filter.date = params.date || filter.date || '';
        filter.sighting = params.sighting || filter.sighting || '';
        filter.camera_model = params.camera_model || filter.camera_model || '';
        filter.trip_id = params.trip_id !== undefined ? (params.trip_id || '') : (filter.trip_id || '');
        filter.newspecies = params.newspecies || filter.newspecies;
        filter.rating = params.rating || filter.rating;
    }

    // When navigating to feed/archive without specific params from another page (or clicking the Feed tab),
    // clear active filters so user returns to a clean all-sightings feed.
    if (page === Constants.ARCHIVE && (!params || Object.keys(params).length === 0)) {
        State.updateSightingFamilyFilter(null);
        if (State.currentPage !== Constants.ARCHIVE) {
            filter.place = '';
            filter.sighting = '';
            filter.date = '';
            filter.trip_id = '';
            State.updateTripIdFilter(null);
            setFilter('place', '');
            setFilter('sighting', '');
            setFilter('date', '');
        }
    }

    if (!isPopstate) {
        var state = { page: page, params: params, filter: filter, sort: State.sort };
        history.pushState(state, '', getUrlFromState(state));
    }

    isSamePageNavigation = (page == State.currentPage);
    if (!isSamePageNavigation) {
        $('.filter-panel').removeClass('mobile-filters-expanded');
        $('.mobile-filter-toggle-btn').removeClass('active');
        if (typeof window !== 'undefined' && window.scrollTo) {
            window.scrollTo(0, 0);
        }
    }

    State.updateCurrentPage(page);
    if ([Constants.ARCHIVE, Constants.EXPLORE_PAGE, Constants.MAP, Constants.STORIES].includes(page)) {
        showLoader('page-load');
    }
    var files = [
        Util.getData("data/" + State.currentMode + "-sightings.json"),
        Util.getData("data/" + State.currentMode + "-species.json"),
        Util.getData("data/" + State.currentMode + "-families.json"),
        Util.getData("data/" + State.currentMode + "-likes.json"),
        Util.getData("data/places.json"),
        Util.getData('data/stories.json'),
        Util.getData('data/site-data.json')
    ];
    Util.readJSONFiles(files, function (json) {
        State.updateData(json);
        computeInternalDataFields();
        initAutocomplete();
        renderPageName(page, params);
        if ([Constants.ARCHIVE, Constants.MAP].includes(State.currentPage)) {
            if (params) setFilters(filter);
        } else {
            setFilters({});
        }
        updatePageUI(State.currentPage);
        switch (State.currentPage) {
            case Constants.HOME:
                renderHome();
                // Keep current mode (do not force default) so the global mode toggle persists across pages
                break;
            case Constants.EXPLORE_MENU:
                State.updateSightingFamilyFilter(null);
                renderExploreMenu();
                break;
            case Constants.MAP_MENU:
                renderMapMenu();
                break;
            case Constants.STORIES:
                renderStories('.stories', 0, params ? params.story : null);
                break;
            case Constants.ARCHIVE:
                State.updateSightingFamilyFilter(null);
                State.updateData({ ...State.data, sightingFamilyFilter: null });
                filterAndSortData(filter);
                fillStats(State.ratingFilter, State.newSpeciesFilter, getFilters);
                renderSightings(0, Constants.ARCHIVE_DATA_PER_PAGE);
                break;
            case Constants.EXPLORE_PAGE:
                filterAndSortData(filter, params);
                fillStats(State.ratingFilter, State.newSpeciesFilter, getFilters);
                renderSightings(0, Constants.ARCHIVE_DATA_PER_PAGE);
                break;
            case Constants.MAP:
                filterAndSortData(filter);
                fillStats(State.ratingFilter, State.newSpeciesFilter, getFilters);
                renderMapPage();
                break;
        }

        setSiteLogo(Constants.MODE, State.currentMode);
        renderModeToggle(State.currentMode);
        updateMobileNavActiveTab(State.currentPage);
        updateMobileFilterToggleBadge();
        updateActiveFilterBadges();

        if (State.currentPage != Constants.HOME) {

        }
        hideLoader('page-load');
    });
}
