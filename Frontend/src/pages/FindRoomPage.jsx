import React from 'react';
import { useSearchParams } from 'react-router-dom';
import FindRoomSection from '../components/FindRoomSection/FindRoomSection';

function FindRoomPage() {
  const [searchParams] = useSearchParams();
  const initialLocation = searchParams.get('location') || '';

  return (
    <>
      <div className="page-banner">
        <div className="container">
          <h1>Find Your Ideal Accommodation</h1>
          <p>
            Search single rooms, shared rooms, 1BHK, and 2BHK apartments tailored to your budget and
            preferred neighborhood.
          </p>
        </div>
      </div>
      <FindRoomSection initialLocation={initialLocation} />
    </>
  );
}

export default FindRoomPage;
