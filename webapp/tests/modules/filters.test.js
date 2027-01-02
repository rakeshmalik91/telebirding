import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as Filters from '../../scripts/modules/public/filters.js';
import State from '../../scripts/modules/public/state.js';
import * as Preview from '../../scripts/modules/public/preview.js';
import Util from '../../scripts/modules/util.js';
import Constants from '../../scripts/modules/constants.js';

vi.mock('../../scripts/modules/public/autocomplete.js', () => ({
    Autocomplete: vi.fn().mockImplementation(function (el, list, callback) {
        const type = $(el).data('value');
        window.callbackCaptor = window.callbackCaptor || {};
        window.callbackCaptor[type] = callback;
        return { arr: list };
    })
}));

const originalIs = $.fn.is;
$.fn.is = vi.fn(function (selector) {
    if (selector === ':visible') return true;
    return originalIs.apply(this, arguments);
});



vi.mock('../../scripts/modules/public/preview.js', () => ({
    removePreviewImage: vi.fn(),
}));

describe('Filters Module', () => {

    beforeEach(() => {
        document.body.innerHTML = `
            <div class="filter" style="display: block;">
                <input data-value="place" />
                <button class="hidden"></button>
                <input data-value="sighting" />
                <input data-value="date" />
                <button class="hidden"></button>
            </div>
            <div class="sortby">
                <button data-value="date"><span class="order asc"></span></button>
                <button data-value="name"><span class="order"></span></button>
                <button data-value="shuffle"><span class="order"></span></button>
            </div>
            <div class="right-pane"></div>
            <div class="newspeciesfilter"></div>
        `;

        // Reset State
        State.data = {
            sightings: [
                {
                    key: 's1',
                    species: { name: 'Rock Pigeon', family: 'Columbidae', tags: ['feral'] },
                    place: 'Central Park',
                    city: 'New York',
                    state: 'NY',
                    country: 'US',
                    dateString: '1 Jan 2023',
                    rating: 3,
                    newSpecies: true,
                    index: 1,
                },
                {
                    key: 's2',
                    species: { name: 'Blue Jay', family: 'Corvidae', tags: ['common'] },
                    place: 'Backyard',
                    city: 'Boston',
                    state: 'MA',
                    country: 'US',
                    dateString: '2 Jan 2023',
                    rating: 5,
                    newSpecies: false,
                    index: 2,
                }
            ],
            countries: {
                'US': { name: 'United States', states: { 'NY': { name: 'New York' }, 'MA': { name: 'Massachusetts' } } }
            },
            filter: {},
            filteredSightings: []
        };
        State.sort = { by: 'date', descending: true };
        State.sightingFamilyFilter = null;
        State.newSpeciesFilter = false;
        State.ratingFilter = 0;
        State.currentPage = Constants.ARCHIVE;
        // initAutocomplete() takes a different path once initialized;
        // reset so autocomplete tests are order-independent.
        State.autocompleteInitialized = false;

        // Reset mocks
        vi.clearAllMocks();
    });

    describe('filterAndSortData', () => {
        it('should call removePreviewImage', () => {
            Filters.filterAndSortData({});
            expect(Preview.removePreviewImage).toHaveBeenCalled();
        });

        it('should handle family params', () => {
            Filters.filterAndSortData({}, { family: 'Corvidae' });
            expect(State.sightingFamilyFilter).toBe('Corvidae');
            expect(State.data.filteredSightings.length).toBe(1);
            expect(State.data.filteredSightings[0].species.name).toBe('Blue Jay');
        });

        it('should filter by sighting (name)', () => {
            Filters.filterAndSortData({ sighting: 'Rock Pigeon' });
            expect(State.data.filteredSightings.length).toBe(1);
            expect(State.data.filteredSightings[0].species.name).toBe('Rock Pigeon');
        });

        it('should filter sighting matching Grey when searching Gray and vice versa', () => {
            State.data.sightings.push({
                key: 's3',
                species: { name: 'Grey Francolin', family: 'Phasianidae', tags: ['gamebird'] },
                place: 'Farm',
                city: 'Delhi',
                state: 'DL',
                country: 'IN',
                dateString: '3 Jan 2023',
                rating: 4,
                newSpecies: false,
                index: 3,
            });

            // Search "Gray" -> should match "Grey Francolin"
            Filters.filterAndSortData({ sighting: 'Gray' });
            expect(State.data.filteredSightings.length).toBe(1);
            expect(State.data.filteredSightings[0].species.name).toBe('Grey Francolin');

            // Search "Grey" -> should match "Grey Francolin"
            Filters.filterAndSortData({ sighting: 'Grey' });
            expect(State.data.filteredSightings.length).toBe(1);
            expect(State.data.filteredSightings[0].species.name).toBe('Grey Francolin');

            // Search "Gray Francolin" -> should match "Grey Francolin"
            Filters.filterAndSortData({ sighting: 'Gray Francolin' });
            expect(State.data.filteredSightings.length).toBe(1);
            expect(State.data.filteredSightings[0].species.name).toBe('Grey Francolin');
        });

        it('should filter by sighting tag', () => {
            Filters.filterAndSortData({ sighting: 'feral' });
            expect(State.data.filteredSightings.length).toBe(1);
            expect(State.data.filteredSightings[0].species.name).toBe('Rock Pigeon');
        });

        it('should filter by sighting family name', () => {
            Filters.filterAndSortData({ sighting: 'Corvidae' });
            expect(State.data.filteredSightings.length).toBe(1);
            expect(State.data.filteredSightings[0].species.name).toBe('Blue Jay');
        });

        it('should filter by exact quoted phrase in name', () => {
            Filters.filterAndSortData({ sighting: '"Rock Pigeon"' });
            expect(State.data.filteredSightings.length).toBe(1);
            expect(State.data.filteredSightings[0].species.name).toBe('Rock Pigeon');
        });

        it('should filter by exact quoted phrase in tag', () => {
            Filters.filterAndSortData({ sighting: '"feral"' });
            expect(State.data.filteredSightings.length).toBe(1);
            expect(State.data.filteredSightings[0].species.name).toBe('Rock Pigeon');
        });

        it('should not match substring when quoted', () => {
            Filters.filterAndSortData({ sighting: '"Pigeon"' });
            expect(State.data.filteredSightings.length).toBe(0);
        });

        it('should not match partial quoted phrase', () => {
            Filters.filterAndSortData({ sighting: '"Rock"' });
            expect(State.data.filteredSightings.length).toBe(0);
        });

        it('should filter by place', () => {
            Filters.filterAndSortData({ place: 'Central Park' });
            expect(State.data.filteredSightings.length).toBe(1);
            expect(State.data.filteredSightings[0].place).toBe('Central Park');
        });

        it('should filter by city', () => {
            Filters.filterAndSortData({ place: 'Boston' });
            expect(State.data.filteredSightings.length).toBe(1);
            expect(State.data.filteredSightings[0].city).toBe('Boston');
        });

        it('should filter by state full name', () => {
            Filters.filterAndSortData({ place: 'New York' });
            expect(State.data.filteredSightings.length).toBe(1);
            expect(State.data.filteredSightings[0].state).toBe('NY');
        });

        it('should filter by country full name', () => {
            Filters.filterAndSortData({ place: 'United States' });
            expect(State.data.filteredSightings.length).toBe(2);
        });

        it('should filter by date', () => {
             Filters.filterAndSortData({ date: '2 Jan 2023' });
             expect(State.data.filteredSightings.length).toBe(1);
             expect(State.data.filteredSightings[0].species.name).toBe('Blue Jay');
        });

        it('should filter by newSpecies', () => {
            State.newSpeciesFilter = true;
            Filters.filterAndSortData({ place: 'Central Park' });
            expect(State.data.filteredSightings.length).toBe(1);
            expect(State.data.filteredSightings[0].species.name).toBe('Rock Pigeon');
        });

        it('should clear newSpeciesFilter when no date or place', () => {
            State.newSpeciesFilter = true;
            Filters.filterAndSortData({});
            expect(State.newSpeciesFilter).toBe(false);
        });

        it('should filter by rating', () => {
            State.ratingFilter = 4;
            Filters.filterAndSortData({});
            expect(State.data.filteredSightings.length).toBe(1);
            expect(State.data.filteredSightings[0].species.name).toBe('Blue Jay');
        });

        it('should sort by name descending', () => {
            State.sort = { by: 'name', descending: true };
            Filters.filterAndSortData({});
            expect(State.data.filteredSightings[0].species.name).toBe('Rock Pigeon');
            expect(State.data.filteredSightings[1].species.name).toBe('Blue Jay');
        });

        it('should sort by name ascending', () => {
            State.sort = { by: 'name', descending: false };
            Filters.filterAndSortData({});
            expect(State.data.filteredSightings[0].species.name).toBe('Blue Jay');
            expect(State.data.filteredSightings[1].species.name).toBe('Rock Pigeon');
        });

        it('should sort by shuffle', () => {
            State.sort = { by: 'shuffle', descending: false };
            Filters.filterAndSortData({});
            expect(State.data.filteredSightings.length).toBe(2);
        });

        it('should sort by key attribute (default sort behavior)', () => {
            State.sort = { by: 'rating', descending: true };
            Filters.filterAndSortData({});
            expect(State.data.filteredSightings[0].rating).toBe(5);
            expect(State.data.filteredSightings[1].rating).toBe(3);
        });

        it('should sort by key attribute ascending', () => {
            State.sort = { by: 'rating', descending: false };
            Filters.filterAndSortData({});
            expect(State.data.filteredSightings[0].rating).toBe(3);
            expect(State.data.filteredSightings[1].rating).toBe(5);
        });

        it('should handle sightings with missing rating during rating filter', () => {
            State.ratingFilter = 4;
            State.data.sightings.push({
                key: 's3',
                species: { name: 'Crow', family: 'Corvidae' },
                rating: undefined
            });
            Filters.filterAndSortData({});
            expect(State.data.filteredSightings.map(s => s.key)).not.toContain('s3');
            State.data.sightings.pop();
        });

        it('should empty the right pane', () => {
            $('.right-pane').html('some content');
            Filters.filterAndSortData({});
            expect($('.right-pane').html()).toBe('');
        });

        it('should filter by camera_model using exact and mapped names', () => {
            State.data.camera_model = {
                's7rv': 'Sony a7R V',
                '200600': 'Sony 200-600mm'
            };

            State.data.sightings = [
                {
                    key: 's1',
                    species: { name: 'Rock Pigeon', family: 'Columbidae' },
                    media: [
                        { camera_model: 'Sony a7R V' }
                    ]
                },
                {
                    key: 's2',
                    species: { name: 'Blue Jay', family: 'Corvidae' },
                    media: [
                        { exif_data: { camera_model: 's7rv' } }
                    ]
                },
                {
                    key: 's3',
                    species: { name: 'Crow', family: 'Corvidae' },
                    media: [
                        { exif_data: {} }
                    ]
                }
            ];

            // Direct raw model match
            Filters.filterAndSortData({ camera_model: 'Sony a7R V' });
            expect(State.data.filteredSightings.map(s => s.key)).toContain('s1');
            expect(State.data.filteredSightings.map(s => s.key)).not.toContain('s3');

            // Resolution mapping match
            Filters.filterAndSortData({ camera_model: 'Sony a7' });
            expect(State.data.filteredSightings.map(s => s.key)).toContain('s1');
            expect(State.data.filteredSightings.map(s => s.key)).toContain('s2');
            expect(State.data.filteredSightings.map(s => s.key)).not.toContain('s3');
        });
    });

    describe('triggerFilter', () => {
        it('should handle place filter on MAP_MENU', () => {
            State.currentPage = Constants.MAP_MENU;
            window.showPage = vi.fn();
            Filters.triggerFilter('place', 'NYC');
            expect(window.showPage).toHaveBeenCalledWith('map', { place: 'NYC' });
        });

        it('should handle rating filter', () => {
            window.showPage = vi.fn();
            Filters.triggerFilter('rating', 3);
            expect(State.ratingFilter).toBe(3);
            expect(window.showPage).toHaveBeenCalled();
        });

        it('should handle rating filter with falsy value', () => {
            window.showPage = vi.fn();
            Filters.triggerFilter('rating', 0);
            expect(State.ratingFilter).toBe(0);
        });

        it('should handle sighting filter when filter is visible', () => {
            window.showPage = vi.fn();
            window.hideRightPane = vi.fn();
            const originalIs = $.fn.is;
            $.fn.is = function(sel) {
                if (sel === ':visible') return true;
                return originalIs.apply(this, arguments);
            };

            $(".filter input[data-value='sighting']").val('test');
            Filters.triggerFilter('sighting', 'Jay');
            expect(window.hideRightPane).toHaveBeenCalled();

            $.fn.is = originalIs;
        });
    });

    describe('filterOnChange', () => {
        it('should apply button-active class for non-empty value', () => {
            window.showPage = vi.fn();
            $(".filter input[data-value='sighting']").val('Pigeon');
            Filters.filterOnChange('sighting');
            expect($(".filter input[data-value='sighting']").hasClass('button-active')).toBe(true);
        });

        it('should remove button-active class for empty value', () => {
            window.showPage = vi.fn();
            $(".filter input[data-value='sighting']").val('').addClass('button-active');
            Filters.filterOnChange('sighting');
            expect($(".filter input[data-value='sighting']").hasClass('button-active')).toBe(false);
        });
    });

    describe('setFilter and getFilter', () => {
        it('should set and get simple filter values', () => {
            Filters.setFilter('place', 'Boston');
            expect($('.filter input[data-value="place"]').val()).toBe('Boston');
            expect(Filters.getFilter('place')).toBe('Boston');
        });

        it('should clear old value if null', () => {
            Filters.setFilter('place', 'Boston');
            Filters.setFilter('place', null);
            expect($('.filter input[data-value="place"]').val()).toBe('');
            expect($('.filter input[data-value="place"]').hasClass('button-active')).toBe(false);
        });

        it('should retrieve multiple filters correctly', () => {
            Filters.setFilter('place', 'Boston');
            Filters.setFilter('sighting', 'Jay');
            const f = Filters.getFilters();
            expect(f.place).toBe('Boston');
            expect(f.sighting).toBe('Jay');
        });

        it('should retrieve empty filter object when filters are not set', () => {
            Filters.setFilter('place', null);
            Filters.setFilter('sighting', null);
            const f = Filters.getFilters();
            expect(f.place).toBe('');
            expect(f.sighting).toBe('');
        });

        it('should handle date filter with button visibility', () => {
            Filters.setFilter('date', '2023');
            expect($(".filter input[data-value='date']").hasClass('button-active')).toBe(true);
        });

        it('should clear date button on null', () => {
            Filters.setFilter('date', '2023');
            Filters.setFilter('date', null);
            expect($(".filter input[data-value='date']").hasClass('button-active')).toBe(false);
        });

        it('should handle rating filter through setFilter', () => {
            Filters.setFilter('rating', 4);
            expect(State.ratingFilter).toBe(4);
        });

        it('should handle rating filter through setFilter with falsy value', () => {
            Filters.setFilter('rating', null);
            expect(State.ratingFilter).toBe(0);
        });

        it('should use URL params as fallback for getFilter', () => {
            // Remove the filter inputs for a specific type to force URL fallback
            $(".filter input[data-value='sighting']").remove();
            // URL params won't have anything set in jsdom, so undefined expected
            const result = Filters.getFilter('sighting');
            expect(result).toBeUndefined();
        });

        it('should use URL params as fallback and decode if present', () => {
            $(".filter input[data-value='sighting']").remove();
            const spy = vi.spyOn(Util, 'getUrlParams').mockReturnValue({ sighting: 'Rock%20Pigeon' });
            const result = Filters.getFilter('sighting');
            expect(result).toBe('Rock Pigeon');
            spy.mockRestore();
        });
    });

    describe('setFilters', () => {
        it('should set multiple filters at once', () => {
            Filters.setFilters({ sighting: 'Jay', place: 'Park', date: '2023', rating: 3 });
            expect($('.filter input[data-value="sighting"]').val()).toBe('Jay');
            expect($('.filter input[data-value="place"]').val()).toBe('Park');
            expect(State.ratingFilter).toBe(3);
        });

        it('should handle null filter object gracefully', () => {
            Filters.setFilters(null);
            // Should not throw
        });
    });

    describe('clearFilter', () => {
        it('should clear specific filter and trigger refresh', () => {
            const originalIs = $.fn.is;
            $.fn.is = function(selector) {
                if (selector === ':visible') return true;
                return originalIs.apply(this, arguments);
            };

            window.showPage = vi.fn();
            Filters.setFilter('place', 'Boston');
            Filters.clearFilter('place');
            expect($('.filter input[data-value="place"]').val()).toBe('');
            expect($('.filter input[data-value="place"]').hasClass('button-active')).toBe(false);
            expect(window.showPage).toHaveBeenCalledWith(Constants.ARCHIVE);

            $.fn.is = originalIs;
        });

        it('should handle clearing date filter with button hide', () => {
            const originalIs = $.fn.is;
            $.fn.is = function(selector) {
                if (selector === ':visible') return true;
                return originalIs.apply(this, arguments);
            };

            window.showPage = vi.fn();
            Filters.setFilter('date', '2023');
            Filters.clearFilter('date');
            expect($('.filter input[data-value="date"]').val()).toBe('');

            $.fn.is = originalIs;
        });
    });

    describe('sortByOnChange', () => {
        it('should toggle descending flag when clicking the same active sort', () => {
            window.showPage = vi.fn();
            Filters.setSort({ by: 'date', descending: true });

            Filters.sortByOnChange('date');

            expect(State.sort.descending).toBe(false);
            expect($(".sortby button[data-value='date'] span.order").hasClass('asc')).toBe(true);
            expect(window.showPage).toHaveBeenCalled();
        });

        it('should change sort by when clicking an inactive sort', () => {
            window.showPage = vi.fn();
            Filters.setSort({ by: 'date', descending: true });

            Filters.sortByOnChange('name');

            expect(State.sort.by).toBe('name');
            expect(State.sort.descending).toBe(false);
            expect($(".sortby button[data-value='name']").hasClass('button-active')).toBe(true);
            expect(window.showPage).toHaveBeenCalled();
        });

        it('should set descending when switching from date to non-date sort', () => {
            window.showPage = vi.fn();
            Filters.setSort({ by: 'name', descending: false });

            Filters.sortByOnChange('date');

            // When switching to 'date' from non-date, descending = (by !== 'date') which is true
            expect(State.sort.by).toBe('date');
            expect(State.sort.descending).toBe(true);
        });

        it('should sort by image grade (rating) descending by default and toggle ascending', () => {
            window.showPage = vi.fn();
            Filters.setSort({ by: 'date', descending: true });

            Filters.sortByOnChange('rating');
            expect(State.sort.by).toBe('rating');
            expect(State.sort.descending).toBe(true);

            Filters.sortByOnChange('rating');
            expect(State.sort.descending).toBe(false);
        });
    });

    describe('setNewSpeciesFilterState and toggle', () => {
        it('should toggle new species filter state', () => {
            window.showPage = vi.fn();
            expect(State.newSpeciesFilter).toBe(false);
            Filters.toggleNewSpeciesFilter();
            expect(State.newSpeciesFilter).toBe(true);
            expect($('.newspeciesfilter').hasClass('active')).toBe(true);
            expect(window.showPage).toHaveBeenCalled();
        });

        it('should toggle back to off', () => {
            window.showPage = vi.fn();
            State.newSpeciesFilter = true;
            Filters.toggleNewSpeciesFilter();
            expect(State.newSpeciesFilter).toBe(false);
            expect($('.newspeciesfilter').hasClass('active')).toBe(false);
        });
    });

    describe('resetRatingFilter', () => {
        it('should reset rating filter to 0 and refresh', () => {
            window.showPage = vi.fn();
            State.ratingFilter = 3;
            Filters.resetRatingFilter();
            expect(State.ratingFilter).toBe(0);
            expect(window.showPage).toHaveBeenCalled();
        });

        it('should still refresh even if already 0', () => {
            window.showPage = vi.fn();
            State.ratingFilter = 0;
            Filters.resetRatingFilter();
            expect(window.showPage).toHaveBeenCalled();
        });
    });

    describe('setSort', () => {
        it('should update sort state and buttons', () => {
            Filters.setSort({ by: 'name', descending: true });
            expect(State.sort.by).toBe('name');
            expect($(".sortby button[data-value='name']").hasClass('button-active')).toBe(true);
        });
    });

    describe('setNewSpeciesFilterState', () => {
        it('should add active class when filter is true', () => {
            State.newSpeciesFilter = true;
            Filters.setNewSpeciesFilterState();
            expect($('.newspeciesfilter').hasClass('active')).toBe(true);
        });

        it('should remove active class when filter is false', () => {
            State.newSpeciesFilter = false;
            Filters.setNewSpeciesFilterState();
            expect($('.newspeciesfilter').hasClass('active')).toBe(false);
        });
    });

    describe('initAutocomplete', () => {
        it('should initialize autocomplete with sighting and place data and callbacks', async () => {
            // filters.js keeps module-level autocomplete instances: once any
            // earlier test created them, initAutocomplete() only updates
            // their lists and never re-registers callbacks. Use a fresh
            // module instance so first-time initialization is observed
            // regardless of execution order.
            vi.resetModules();
            const FreshFilters = await import('../../scripts/modules/public/filters.js');
            const FreshState = (await import('../../scripts/modules/public/state.js')).default;
            FreshState.data = {
                sightings: [
                    { key: 's1', species: { name: 'Rock Pigeon', family: 'Columbidae', tags: ['feral'] }, place: 'Central Park', city: 'New York', state: 'NY', country: 'US' },
                    { key: 's2', species: { name: 'Blue Jay', family: 'Corvidae', tags: ['common'] }, place: 'Backyard', city: 'Boston', state: 'MA', country: 'US' }
                ],
                countries: {
                    'US': { name: 'United States', states: { 'NY': { name: 'New York' }, 'MA': { name: 'Massachusetts' } } }
                }
            };
            FreshState.currentPage = Constants.ARCHIVE;

            window.callbackCaptor = {};
            document.body.innerHTML = `
                <div class="filter">
                    <input data-value="sighting" />
                    <input data-value="place" />
                </div>
            `;

            FreshFilters.initAutocomplete();
            expect(FreshState.autocompleteInitialized).toBe(true);

            window.showPage = vi.fn();
            // Trigger callbacks
            if (window.callbackCaptor.sighting) window.callbackCaptor.sighting('Pigeon');
            if (window.callbackCaptor.place) window.callbackCaptor.place('Park');

            expect(window.showPage).toHaveBeenCalled();
        });

        it('should update existing autocomplete instances if already initialized', () => {
            Filters.initAutocomplete();
            Filters.initAutocomplete();
            expect(State.autocompleteInitialized).toBe(true);
        });
    });

    describe('updateActiveFilterBadges & clearFamilyFilter', () => {
        beforeEach(() => {
            document.body.innerHTML = `
                <div class="filter-panel">
                    <div class="filter">
                        <div class="component filter-name-component">
                            <input data-value="sighting" value="" />
                            <button class="name-filter-badge active-filter-badge hidden"></button>
                        </div>
                        <div class="component filter-location-component">
                            <input data-value="place" value="" />
                            <button class="place-filter-badge active-filter-badge hidden"></button>
                        </div>
                        <div class="filter-active-badges-row">
                            <div class="component filter-family-component">
                                <button class="family-filter-badge active-filter-badge hidden"></button>
                            </div>
                            <div class="component filter-date-component">
                                <input data-value="date" value="" />
                                <button class="date-filter active-filter-badge hidden"></button>
                            </div>
                        </div>
                    </div>
                </div>
            `;
            State.sightingFamilyFilter = null;
        });

        it('should show family filter badge when sightingFamilyFilter is set', () => {
            State.updateSightingFamilyFilter('Corvidae');
            Filters.updateActiveFilterBadges();
            expect($('.family-filter-badge').hasClass('active')).toBe(true);
            expect($('.family-filter-badge').text()).toBe('Corvidae');
            expect($('.filter-panel').hasClass('has-family-filter')).toBe(true);
            expect($('.filter-panel').hasClass('has-active-filters')).toBe(true);
        });

        it('should clear family filter and navigate to explore_menu on clearFamilyFilter', () => {
            window.showPage = vi.fn();
            State.updateSightingFamilyFilter('Corvidae');
            Filters.updateActiveFilterBadges();
            expect(State.sightingFamilyFilter).toBe('Corvidae');

            Filters.clearFamilyFilter();
            expect(State.sightingFamilyFilter).toBeNull();
            expect(window.showPage).toHaveBeenCalledWith(Constants.EXPLORE_MENU);
            expect($('.family-filter-badge').hasClass('active')).toBe(false);
            expect($('.filter-panel').hasClass('has-family-filter')).toBe(false);
        });
    });

    describe('Pinned sightings sorting', () => {
        beforeEach(() => {
            State.data = {
                sightings: [
                    { key: 's1', species: { name: 'A-Bird' }, date: '2023-01-01', pinned: false, index: 1 },
                    { key: 's2', species: { name: 'Z-Bird' }, date: '2023-02-01', pinned: true, index: 2 },
                    { key: 's3', species: { name: 'M-Bird' }, date: '2023-03-01', pinned: false, index: 3 },
                    { key: 's4', species: { name: 'B-Bird' }, date: '2023-04-01', pinned: true, index: 4 }
                ],
                camera_model: {}
            };
            State.sort = { by: 'date', descending: false };
        });

        it('should place pinned sightings at top while preserving their internal sort order by date', () => {
            Filters.filterAndSortData({});
            const keys = State.data.filteredSightings.map(s => s.key);
            // Pinned are s2 (Feb) and s4 (Apr). Ascending date: s2, then s4.
            // Unpinned are s1 (Jan) and s3 (Mar). Ascending date: s1, then s3.
            expect(keys).toEqual(['s2', 's4', 's1', 's3']);
        });

        it('should place pinned sightings at top while preserving their internal sort order by name', () => {
            State.sort = { by: 'name', descending: false };
            Filters.filterAndSortData({});
            const keys = State.data.filteredSightings.map(s => s.key);
            // Pinned: B-Bird (s4), Z-Bird (s2). Ascending name: s4, then s2.
            // Unpinned: A-Bird (s1), M-Bird (s3). Ascending name: s1, then s3.
            expect(keys).toEqual(['s4', 's2', 's1', 's3']);
        });
    });

    describe('trip_id filter', () => {
        it('should filter sightings by trip_id without rendering a UI filter input', () => {
            State.data.sightings = [
                { key: 's1', species: { name: 'Bird A' }, trip_id: 'andaman-2026', date: 1, index: 1 },
                { key: 's2', species: { name: 'Bird B' }, trip_id: 'sri-lanka-2026', date: 2, index: 2 },
                { key: 's3', species: { name: 'Bird C' }, date: 3, index: 3 }
            ];
            State.sort = { by: 'date', descending: false };

            Filters.setFilter('trip_id', 'andaman-2026');
            expect(State.tripIdFilter).toBe('andaman-2026');
            expect(Filters.getFilters().trip_id).toBe('andaman-2026');
            expect($('.filter input[data-value="trip_id"]').length).toBe(0);

            Filters.filterAndSortData(Filters.getFilters());
            expect(State.data.filteredSightings.map(s => s.key)).toEqual(['s1']);

            Filters.setFilter('trip_id', '');
            expect(State.tripIdFilter).toBeNull();
        });

        it('should keep the lifer filter active when filtering a trip', () => {
            State.data.sightings = [
                { key: 's1', species: { name: 'Lifer' }, trip_id: 'andaman-2026', newSpecies: true, date: 1, index: 1 },
                { key: 's2', species: { name: 'Seen before' }, trip_id: 'andaman-2026', newSpecies: false, date: 2, index: 2 },
                { key: 's3', species: { name: 'Other trip lifer' }, trip_id: 'sri-lanka-2026', newSpecies: true, date: 3, index: 3 }
            ];
            State.newSpeciesFilter = true;
            Filters.setFilter('trip_id', 'andaman-2026');

            Filters.filterAndSortData(Filters.getFilters());

            expect(State.newSpeciesFilter).toBe(true);
            expect(State.data.filteredSightings.map(s => s.key)).toEqual(['s1']);
        });

        it('should format trip_id into readable display text and update/clear the trip badge', () => {
            expect(Filters.formatTripIdForDisplay('andaman-feb-mar-2026')).toBe('Andaman, Feb-Mar 2026');
            expect(Filters.formatTripIdForDisplay('lrk-nalsarovar-jan-2026')).toBe('LRK Nalsarovar, Jan 2026');
            expect(Filters.formatTripIdForDisplay('dnp-dec-2023')).toBe('DNP, Dec 2023');

            $('.filter').append(`
                <div class="filter-active-badges-row">
                    <div class="component filter-trip-component">
                        <button type="button" class="hidden trip-filter-badge active-filter-badge"></button>
                    </div>
                </div>
            `);

            Filters.setFilter('trip_id', 'andaman-feb-mar-2026');
            expect($('.trip-filter-badge').hasClass('hidden')).toBe(false);
            expect($('.trip-filter-badge').text()).toBe('Andaman, Feb-Mar 2026');
            expect($('.filter-trip-component').hasClass('has-active-filter')).toBe(true);

            window.showPage = vi.fn();
            Filters.clearTripFilter();
            expect(State.tripIdFilter).toBeNull();
            expect($('.trip-filter-badge').hasClass('hidden')).toBe(true);
            expect(window.showPage).toHaveBeenCalledWith(State.currentPage, expect.objectContaining({ trip_id: '' }));
        });
    });
});


