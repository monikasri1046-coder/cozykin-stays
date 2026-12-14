import React from 'react';
import LocationSection from '../components/LocationSection/LocationSection';

function LocationPage() {
  return (
    <>
      <div className="page-banner">
        <div className="container">
          <h1>Search by Location</h1>
          <p>
            Discover rooms and compatible roommates near your workplace, university, or favorite
            neighborhood.
          </p>
        </div>
      </div>
      <LocationSection />
    </>
  );
}

export default LocationPage;
