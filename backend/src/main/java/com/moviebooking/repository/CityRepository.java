package com.moviebooking.repository;

import com.moviebooking.entity.City;
import java.util.List;
import org.springframework.data.repository.Repository;

public interface CityRepository extends Repository<City, String> {
    List<City> findAllByOrderById();
}
